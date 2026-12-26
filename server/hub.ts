interface WsClient {
  readyState: number;
  send: (data: string) => void;
  on: (event: 'close', listener: () => void) => void;
}
import type {
  AppConfigPublic,
  CalendarSnapshot,
  DashboardAlert,
  DemoDevicesState,
  PcSnapshot,
  ShutdownStatus,
  TopicEnvelope,
  TopicKey,
  UsageSnapshot,
  WeatherSnapshot,
  WsMessage,
} from '../shared/types.js';
import { toPublicConfig } from './config.js';
import { PcCollector } from './collectors/pc.js';
import { fetchWeather } from './collectors/weather.js';
import { CalendarCollector } from './collectors/calendar.js';
import { UsageManager } from './usage/index.js';
import { deviceAdapter } from './devices/adapter.js';
import { getShutdownStatus } from './actions/power.js';

const PC_INTERVAL_MS = 2_000;
const USAGE_INTERVAL_MS = 60_000;
const CALENDAR_INTERVAL_MS = 5 * 60_000;
const WEATHER_INTERVAL_MS = 10 * 60_000;
const MAX_ALERTS = 100;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timeout (${ms / 1000}s)`)), ms);
    promise
      .then((v) => {
        clearTimeout(timer);
        resolve(v);
      })
      .catch((e) => {
        clearTimeout(timer);
        reject(e);
      });
  });
}

function makeEnvelope<T>(
  type: TopicKey,
  data: T | null,
  status: TopicEnvelope<T>['status'],
  error?: string
): TopicEnvelope<T> {
  return {
    type,
    data,
    status,
    error,
    updatedAt: new Date().toISOString(),
  };
}

export class DashboardHub {
  private readonly clients = new Set<WsClient>();
  private readonly pcCollector = new PcCollector();
  private readonly calendarCollector = new CalendarCollector();
  readonly usageManager = new UsageManager();

  private timers: NodeJS.Timeout[] = [];
  private runningCollectors = new Set<string>();
  private alerts: DashboardAlert[] = [];

  private topics: {
    pc: TopicEnvelope<PcSnapshot>;
    weather: TopicEnvelope<WeatherSnapshot>;
    calendar: TopicEnvelope<CalendarSnapshot>;
    usage: TopicEnvelope<UsageSnapshot>;
    devices: TopicEnvelope<DemoDevicesState>;
    alerts: TopicEnvelope<DashboardAlert[]>;
    config: TopicEnvelope<AppConfigPublic>;
  } = {
    pc: makeEnvelope<PcSnapshot>('pc', null, 'loading'),
    weather: makeEnvelope<WeatherSnapshot>('weather', null, 'loading'),
    calendar: makeEnvelope<CalendarSnapshot>('calendar', null, 'loading'),
    usage: makeEnvelope<UsageSnapshot>('usage', null, 'loading'),
    devices: makeEnvelope<DemoDevicesState>('devices', null, 'loading'),
    alerts: makeEnvelope<DashboardAlert[]>('alerts', [], 'ok'),
    config: makeEnvelope<AppConfigPublic>('config', null, 'loading'),
  };

  async bootstrap(): Promise<void> {
    await this.pcCollector.init();
    const devices = await deviceAdapter.getState();
    this.topics.devices = makeEnvelope('devices', devices, 'ok');
    this.topics.config = makeEnvelope(
      'config',
      toPublicConfig(this.pcCollector.getHibernateEnabled()),
      'ok'
    );
  }

  getHibernateEnabled(): boolean {
    return this.pcCollector.getHibernateEnabled();
  }

  private broadcast(msg: WsMessage): void {
    if (this.clients.size === 0) return;
    const raw = JSON.stringify(msg);
    for (const ws of this.clients) {
      if (ws.readyState === 1) {
        try {
          ws.send(raw);
        } catch {
          // ignore broken socket
        }
      }
    }
  }

  broadcastShutdown(shutdown: ShutdownStatus): void {
    this.broadcast({ event: 'shutdown_status', shutdown });
  }

  broadcastSceneEffect(effect: 'expand_youtube' | 'collapse_youtube'): void {
    this.broadcast({ event: 'scene_effect', effect });
  }

  pushAlerts(newAlerts: DashboardAlert[]): void {
    if (newAlerts.length === 0) return;
    const existingIds = new Set(this.alerts.map((a) => a.id));
    let changed = false;
    for (const a of newAlerts) {
      if (!existingIds.has(a.id)) {
        this.alerts.unshift(a);
        changed = true;
      }
    }
    if (!changed) return;
    if (this.alerts.length > MAX_ALERTS) {
      this.alerts.splice(MAX_ALERTS);
    }
    this.topics.alerts = makeEnvelope('alerts', this.alerts.slice(), 'ok');
    this.broadcast({ event: 'alerts', alerts: this.alerts.slice() });
  }

  publishDevices(state: DemoDevicesState): void {
    this.topics.devices = makeEnvelope('devices', state, 'ok');
    this.broadcast({ event: 'update', envelope: this.topics.devices });
  }

  publishConfig(): void {
    this.topics.config = makeEnvelope(
      'config',
      toPublicConfig(this.pcCollector.getHibernateEnabled()),
      'ok'
    );
    this.broadcast({ event: 'update', envelope: this.topics.config });
  }

  addClient(ws: WsClient): void {
    const wasEmpty = this.clients.size === 0;
    this.clients.add(ws);

    // Send immediate full snapshot
    const snapshotMsg: WsMessage = {
      event: 'snapshot',
      topics: this.topics as unknown as Record<TopicKey, TopicEnvelope<unknown>>,
      shutdown: getShutdownStatus(),
      alerts: this.alerts.slice(),
    };
    try {
      ws.send(JSON.stringify(snapshotMsg));
    } catch {
      // ignore
    }

    if (wasEmpty) {
      this.startSchedulers();
      void this.refreshAll();
    }

    ws.on('close', () => {
      this.clients.delete(ws);
      if (this.clients.size === 0) {
        this.stopSchedulers();
      }
    });
  }

  private startSchedulers(): void {
    this.stopSchedulers();
    this.timers.push(setInterval(() => void this.runPc(), PC_INTERVAL_MS));
    this.timers.push(setInterval(() => void this.runUsage(false), USAGE_INTERVAL_MS));
    this.timers.push(setInterval(() => void this.runCalendar(true), CALENDAR_INTERVAL_MS));
    this.timers.push(setInterval(() => void this.runWeather(), WEATHER_INTERVAL_MS));
  }

  stopSchedulers(): void {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
  }

  async runPc(): Promise<void> {
    if (this.runningCollectors.has('pc')) return;
    this.runningCollectors.add('pc');
    try {
      const data = await withTimeout(this.pcCollector.collect(), 8000, 'PC collector');
      this.topics.pc = makeEnvelope('pc', data, 'ok');
      this.broadcast({ event: 'update', envelope: this.topics.pc });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi đọc PC';
      this.topics.pc = makeEnvelope('pc', this.topics.pc.data, 'error', msg);
      this.broadcast({ event: 'update', envelope: this.topics.pc });
    } finally {
      this.runningCollectors.delete('pc');
    }
  }

  async runWeather(): Promise<void> {
    if (this.runningCollectors.has('weather')) return;
    this.runningCollectors.add('weather');
    try {
      const data = await withTimeout(fetchWeather(), 8000, 'Weather');
      this.topics.weather = makeEnvelope('weather', data, 'ok');
      this.broadcast({ event: 'update', envelope: this.topics.weather });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi tải thời tiết';
      this.topics.weather = makeEnvelope(
        'weather',
        this.topics.weather.data,
        this.topics.weather.data ? 'stale' : 'error',
        msg
      );
      this.broadcast({ event: 'update', envelope: this.topics.weather });
    } finally {
      this.runningCollectors.delete('weather');
    }
  }

  async runCalendar(forceIcal = true): Promise<void> {
    if (this.runningCollectors.has('calendar')) return;
    this.runningCollectors.add('calendar');
    try {
      const { snapshot, newAlerts } = await withTimeout(
        this.calendarCollector.collect(forceIcal),
        8000,
        'Calendar'
      );
      this.topics.calendar = makeEnvelope('calendar', snapshot, 'ok');
      this.broadcast({ event: 'update', envelope: this.topics.calendar });
      this.pushAlerts(newAlerts);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi tải lịch';
      this.topics.calendar = makeEnvelope('calendar', this.topics.calendar.data, 'error', msg);
      this.broadcast({ event: 'update', envelope: this.topics.calendar });
    } finally {
      this.runningCollectors.delete('calendar');
    }
  }

  async runUsage(forceExternal = false): Promise<void> {
    if (this.runningCollectors.has('usage')) return;
    this.runningCollectors.add('usage');
    try {
      const { snapshot, newAlerts } = await withTimeout(
        this.usageManager.collect(forceExternal),
        12000,
        'Usage'
      );
      this.topics.usage = makeEnvelope('usage', snapshot, 'ok');
      this.broadcast({ event: 'update', envelope: this.topics.usage });
      this.pushAlerts(newAlerts);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi tải AI Usage';
      this.topics.usage = makeEnvelope('usage', this.topics.usage.data, 'error', msg);
      this.broadcast({ event: 'update', envelope: this.topics.usage });
    } finally {
      this.runningCollectors.delete('usage');
    }
  }

  async refreshAll(): Promise<void> {
    await Promise.allSettled([
      this.runPc(),
      this.runWeather(),
      this.runCalendar(true),
      this.runUsage(true),
    ]);
  }
}
