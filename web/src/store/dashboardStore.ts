import { create } from 'zustand';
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
} from '@shared/types';

export type PageId =
  | 'home'
  | 'pc'
  | 'usage'
  | 'calendar'
  | 'rooms'
  | 'scenes'
  | 'network'
  | 'buttons'
  | 'tablet'
  | 'settings';

export type HomeCardId = 'purifier' | 'fan' | 'lights' | 'pc';

export interface UiPrefs {
  hiddenCards: HomeCardId[];
  cardOrder: HomeCardId[];
  swapUsageOnHome: boolean;
  dimMode: boolean;
  scaleMode: 'fit' | 'fill';
  youtubeUrl: string;
  youtubeVolume: number;
  readAlertIds: string[];
  sortUsageLowestFirst: boolean;
}

const PREFS_KEY = 'personal_dashboard_prefs_v1';

const DEFAULT_PREFS: UiPrefs = {
  hiddenCards: [],
  cardOrder: ['purifier', 'fan', 'lights', 'pc'],
  swapUsageOnHome: false,
  dimMode: false,
  scaleMode: 'fit',
  youtubeUrl: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
  youtubeVolume: 65,
  readAlertIds: [],
  sortUsageLowestFirst: false,
};

function loadPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UiPrefs>;
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      hiddenCards: Array.isArray(parsed.hiddenCards) ? parsed.hiddenCards : [],
      cardOrder:
        Array.isArray(parsed.cardOrder) && parsed.cardOrder.length === 4
          ? parsed.cardOrder
          : DEFAULT_PREFS.cardOrder,
      readAlertIds: Array.isArray(parsed.readAlertIds) ? parsed.readAlertIds.slice(-200) : [],
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePrefs(prefs: UiPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

function emptyEnvelope<T>(type: TopicKey): TopicEnvelope<T> {
  return {
    type,
    data: null,
    updatedAt: new Date().toISOString(),
    status: 'loading',
  };
}

interface DashboardState {
  activePage: PageId;
  setActivePage: (page: PageId) => void;

  wsStatus: 'connecting' | 'connected' | 'disconnected';
  setWsStatus: (s: 'connecting' | 'connected' | 'disconnected') => void;

  topics: {
    pc: TopicEnvelope<PcSnapshot>;
    weather: TopicEnvelope<WeatherSnapshot>;
    calendar: TopicEnvelope<CalendarSnapshot>;
    usage: TopicEnvelope<UsageSnapshot>;
    devices: TopicEnvelope<DemoDevicesState>;
    alerts: TopicEnvelope<DashboardAlert[]>;
    config: TopicEnvelope<AppConfigPublic>;
  };

  alerts: DashboardAlert[];
  shutdown: ShutdownStatus;

  prefs: UiPrefs;
  updatePrefs: (patch: Partial<UiPrefs>) => void;
  markAllAlertsRead: () => void;

  // Modals / Popovers
  usagePopupOpen: boolean;
  setUsagePopupOpen: (open: boolean) => void;
  customizeOpen: boolean;
  setCustomizeOpen: (open: boolean) => void;
  notificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  ytExpanded: boolean;
  setYtExpanded: (open: boolean) => void;
  screensaverOpen: boolean;
  setScreensaverOpen: (open: boolean) => void;

  // WS ingestion
  applySnapshot: (
    topics: Record<TopicKey, TopicEnvelope<unknown>>,
    shutdown: ShutdownStatus,
    alerts: DashboardAlert[]
  ) => void;
  applyEnvelope: (envelope: TopicEnvelope<unknown>) => void;
  setAlerts: (alerts: DashboardAlert[]) => void;
  setShutdown: (shutdown: ShutdownStatus) => void;
}

export const useDashboardStore = create<DashboardState>((set, get) => ({
  activePage: 'home',
  setActivePage: (page) => set({ activePage: page }),

  wsStatus: 'connecting',
  setWsStatus: (wsStatus) => set({ wsStatus }),

  topics: {
    pc: emptyEnvelope<PcSnapshot>('pc'),
    weather: emptyEnvelope<WeatherSnapshot>('weather'),
    calendar: emptyEnvelope<CalendarSnapshot>('calendar'),
    usage: emptyEnvelope<UsageSnapshot>('usage'),
    devices: emptyEnvelope<DemoDevicesState>('devices'),
    alerts: emptyEnvelope<DashboardAlert[]>('alerts'),
    config: emptyEnvelope<AppConfigPublic>('config'),
  },

  alerts: [],
  shutdown: { active: false, remainingSec: 0 },

  prefs: loadPrefs(),
  updatePrefs: (patch) => {
    const next = { ...get().prefs, ...patch };
    savePrefs(next);
    set({ prefs: next });
  },
  markAllAlertsRead: () => {
    const ids = get().alerts.map((a) => a.id);
    const merged = Array.from(new Set([...get().prefs.readAlertIds, ...ids])).slice(-300);
    const next = { ...get().prefs, readAlertIds: merged };
    savePrefs(next);
    set({ prefs: next });
  },

  usagePopupOpen: false,
  setUsagePopupOpen: (usagePopupOpen) => set({ usagePopupOpen }),
  customizeOpen: false,
  setCustomizeOpen: (customizeOpen) => set({ customizeOpen }),
  notificationsOpen: false,
  setNotificationsOpen: (notificationsOpen) => set({ notificationsOpen }),
  searchOpen: false,
  setSearchOpen: (searchOpen) => set({ searchOpen }),
  ytExpanded: false,
  setYtExpanded: (ytExpanded) => set({ ytExpanded }),
  screensaverOpen: false,
  setScreensaverOpen: (screensaverOpen) => set({ screensaverOpen }),

  applySnapshot: (incoming, shutdown, alerts) =>
    set((state) => ({
      topics: {
        pc: (incoming.pc as TopicEnvelope<PcSnapshot>) || state.topics.pc,
        weather: (incoming.weather as TopicEnvelope<WeatherSnapshot>) || state.topics.weather,
        calendar: (incoming.calendar as TopicEnvelope<CalendarSnapshot>) || state.topics.calendar,
        usage: (incoming.usage as TopicEnvelope<UsageSnapshot>) || state.topics.usage,
        devices: (incoming.devices as TopicEnvelope<DemoDevicesState>) || state.topics.devices,
        alerts: (incoming.alerts as TopicEnvelope<DashboardAlert[]>) || state.topics.alerts,
        config: (incoming.config as TopicEnvelope<AppConfigPublic>) || state.topics.config,
      },
      shutdown,
      alerts,
    })),

  applyEnvelope: (envelope) =>
    set((state) => ({
      topics: {
        ...state.topics,
        [envelope.type]: envelope,
      },
    })),

  setAlerts: (alerts) => set({ alerts }),
  setShutdown: (shutdown) => set({ shutdown }),
}));
