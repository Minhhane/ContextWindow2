export type TopicKey =
  | 'pc'
  | 'weather'
  | 'calendar'
  | 'usage'
  | 'devices'
  | 'alerts'
  | 'config';

export type TopicStatus = 'loading' | 'ok' | 'stale' | 'error' | 'unconfigured';

export interface TopicEnvelope<T = unknown> {
  type: TopicKey;
  data: T | null;
  updatedAt: string;
  status: TopicStatus;
  error?: string;
}

export interface PcDiskInfo {
  mount: string;
  label: string;
  mediaType: 'SSD' | 'HDD' | 'UNKNOWN';
  sizeBytes: number;
  usedBytes: number;
  usedPct: number;
}

export interface PcNetworkInterface {
  iface: string;
  ifaceName: string;
  ip4: string;
  mac: string;
  type: string;
  speedMbps: number | null;
  operstate: string;
  rxKBps: number;
  txKBps: number;
}

export interface PcHistoryPoint {
  ts: number;
  cpuPct: number;
  gpuPct: number | null;
  ramPct: number;
  netRxKBps: number;
  netTxKBps: number;
}

export interface PcSnapshot {
  cpuLoadPct: number | null;
  cpuTempC: number | null;
  cpuModel: string;
  cpuCores: number;
  gpuLoadPct: number | null;
  gpuTempC: number | null;
  gpuName: string | null;
  gpuSource: 'nvidia-smi' | 'windows-counter' | 'systeminformation' | 'none';
  ramUsedPct: number | null;
  ramUsedGb: number | null;
  ramTotalGb: number | null;
  ssdUsedPct: number | null;
  hddUsedPct: number | null;
  disks: PcDiskInfo[];
  netRxKBps: number;
  netTxKBps: number;
  interfaces: PcNetworkInterface[];
  uptimeSec: number;
  history: PcHistoryPoint[];
  lhmConnected: boolean;
  hibernateEnabled: boolean;
  internetReachable: boolean;
}

export interface WeatherSnapshot {
  tempC: number;
  minC: number;
  maxC: number;
  conditionText: string;
  conditionIcon: 'sun' | 'partly' | 'cloud' | 'rain' | 'storm' | 'fog' | 'moon';
  locationName: string;
  lat: number;
  lon: number;
  timezone: string;
  isDay: boolean;
}

export interface CalendarEvent {
  id: string;
  title: string;
  startIso: string;
  endIso?: string;
  allDay?: boolean;
  source: 'local' | 'ical';
  localId?: string;
  sceneId?: SceneId | null;
  description?: string;
  location?: string;
  repeatDays?: number[]; // 0=CN..6=T7
  timeHHMM?: string;
}

export interface LocalScheduleItem {
  id: string;
  title: string;
  time: string; // "HH:mm"
  date?: string; // "YYYY-MM-DD" (for one-off event)
  repeatDays: number[]; // 0=Sun..6=Sat (empty = one-off date)
  sceneId?: SceneId | null;
  description?: string;
  enabled: boolean;
}

export interface CalendarSnapshot {
  events: CalendarEvent[]; // expanded events around current month (-45d..+60d)
  upcoming: CalendarEvent[]; // next 3 events starting soon / active
  localItems: LocalScheduleItem[];
  icalConfigured: boolean;
  icalStatus: 'unconfigured' | 'ok' | 'error';
  icalError?: string;
  icalEventCount: number;
}

export type UsageSource = 'live' | 'estimated' | 'manual';

export type ProviderType =
  | 'antigravity'
  | 'openrouter'
  | 'deepseek'
  | 'openai'
  | 'anthropic'
  | 'custom'
  | 'manual';

export type UsageUnit = 'usd' | 'cny' | 'tokens' | 'requests' | 'pct';

export interface UsageWindow {
  id: string;
  label: string; // e.g., "Weekly limit", "5h limit", "Credit"
  remainingPct: number | null; // 0..100, null = unknown
  remaining?: number;
  limit?: number;
  unit?: UsageUnit;
  resetAt?: string; // ISO string
  estimatedExhaustAt?: string | null; // ISO string if >=30m decreasing RAM samples
  source?: UsageSource;
}

export interface UsageGroup {
  id: string;
  displayName: string; // e.g., "Gemini Models", "Claude and GPT models"
  description?: string;
  windows: UsageWindow[];
}

export interface ProviderUsage {
  id: string;
  type: ProviderType;
  name: string;
  group?: string;
  groups?: UsageGroup[]; // Used by Antigravity (exact popup grouping)
  source: UsageSource;
  windows: UsageWindow[];
  updatedAt: string;
  status: 'ok' | 'stale' | 'error' | 'unconfigured';
  staleReason?: string;
  error?: string;
  rateLimitedUntil?: string;
}

export interface UsageSnapshot {
  providers: ProviderUsage[];
  recommendation: string | null;
  lowestWindow: {
    providerId: string;
    providerName: string;
    label: string;
    remainingPct: number;
    source: UsageSource;
    resetAt?: string;
  } | null;
  fetchedAt: string;
}

export type SceneId =
  | 'work'
  | 'game'
  | 'movie'
  | 'sleep'
  | 'away'
  | 'lights_off';

export type PurifierMode = 'auto' | 'sleep' | 'manual' | 'level';
export type FanMode = 'natural' | 'sleep' | 'normal';

export interface DemoDevicesState {
  activeScene: SceneId | null;
  airPurifier: {
    on: boolean;
    pm25: number;
    tempC: number;
    humidityPct: number;
    filterPct: number;
    mode: PurifierMode;
  };
  fan: {
    on: boolean;
    speed: number; // 1..8
    mode: FanMode;
    oscillate: boolean;
    led: boolean;
  };
  lights: {
    center: boolean;
    kitchen: boolean;
    cabinet: boolean;
  };
  deskLampPct: number; // 0..100
  screenLedPct: number; // 0..100
  ac: {
    on: boolean;
    timerMinutes: number | null;
    tempC: number;
  };
}

export interface DashboardAlert {
  id: string;
  kind: 'usage' | 'calendar' | 'system';
  severity: 'info' | 'warning' | 'danger';
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}

export interface CustomProviderConfig {
  url: string;
  method: 'GET' | 'POST';
  headers: Record<string, string>; // supports {{KEY}} placeholder
  body?: string;
  remainingPath: string;
  limitPath?: string;
  resetPath?: string;
  unit?: UsageUnit;
  mode?: 'remaining' | 'used';
}

export interface ManualProviderConfig {
  limit: number;
  used: number;
  unit: UsageUnit;
  resetCycle: '5h' | 'daily' | 'weekly' | 'monthly' | 'custom_hours';
  customHours?: number;
  nextResetAt: string;
}

export interface ProviderConfigPublic {
  id: string;
  type: Exclude<ProviderType, 'antigravity'>;
  name: string;
  enabled: boolean;
  hasKey: boolean;
  maskedKey: string | null;
  // Provider-specific non-secret settings
  monthlyBudgetUsd?: number;
  topUpAmount?: number;
  topUpCurrency?: 'USD' | 'CNY';
  custom?: CustomProviderConfig;
  manual?: ManualProviderConfig;
}

export interface AppConfigPublic {
  location: {
    name: string;
    lat: number;
    lon: number;
    timezone: string;
  };
  lhmUrl: string;
  powerActionsEnabled: boolean;
  hasIcalUrl: boolean;
  maskedIcalUrl: string | null;
  hasYoutubeApiKey: boolean;
  maskedYoutubeApiKey: string | null;
  providers: ProviderConfigPublic[];
  hibernateEnabled: boolean;
  bindAddress: string;
}

export interface ShutdownStatus {
  active: boolean;
  remainingSec: number;
  message?: string;
}

export type WsMessage =
  | {
      event: 'snapshot';
      topics: Record<TopicKey, TopicEnvelope<unknown>>;
      shutdown: ShutdownStatus;
      alerts: DashboardAlert[];
    }
  | {
      event: 'update';
      envelope: TopicEnvelope<unknown>;
    }
  | {
      event: 'alerts';
      alerts: DashboardAlert[];
    }
  | {
      event: 'shutdown_status';
      shutdown: ShutdownStatus;
    }
  | {
      event: 'scene_effect';
      effect: 'expand_youtube' | 'collapse_youtube';
    };

export const SCENE_META: Array<{ id: SceneId; label: string }> = [
  { id: 'work', label: 'Làm việc' },
  { id: 'game', label: 'Chơi game' },
  { id: 'movie', label: 'Xem phim' },
  { id: 'sleep', label: 'Đi ngủ' },
  { id: 'away', label: 'Ra ngoài' },
  { id: 'lights_off', label: 'Tắt' },
];
