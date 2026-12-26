import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';
import type {
  AppConfigPublic,
  CustomProviderConfig,
  LocalScheduleItem,
  ManualProviderConfig,
  ProviderConfigPublic,
  ProviderType,
} from '../shared/types.js';
import { maskSecret } from './security.js';

const ROOT_DIR = process.cwd();
const ENV_PATH = path.join(ROOT_DIR, '.env');
const CONFIG_PATH = path.join(ROOT_DIR, 'config.local.json');
const SCHEDULE_PATH = path.join(ROOT_DIR, 'schedule.json');

// Load .env into process.env on startup
dotenv.config({ path: ENV_PATH });

const customConfigSchema = z.object({
  url: z.string().url().refine((u) => u.startsWith('http://') || u.startsWith('https://')),
  method: z.enum(['GET', 'POST']).default('GET'),
  headers: z.record(z.string()).default({}),
  body: z.string().optional(),
  remainingPath: z.string().min(1),
  limitPath: z.string().optional(),
  resetPath: z.string().optional(),
  unit: z.enum(['usd', 'cny', 'tokens', 'requests', 'pct']).optional(),
  mode: z.enum(['remaining', 'used']).optional(),
});

const manualConfigSchema = z.object({
  limit: z.number().positive(),
  used: z.number().min(0),
  unit: z.enum(['usd', 'cny', 'tokens', 'requests', 'pct']),
  resetCycle: z.enum(['5h', 'daily', 'weekly', 'monthly', 'custom_hours']),
  customHours: z.number().positive().optional(),
  nextResetAt: z.string(),
});

const providerConfigSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['openrouter', 'deepseek', 'openai', 'anthropic', 'custom', 'manual']),
  name: z.string().min(1),
  enabled: z.boolean().default(true),
  envKeyName: z.string().optional(),
  monthlyBudgetUsd: z.number().positive().optional(),
  topUpAmount: z.number().positive().optional(),
  topUpCurrency: z.enum(['USD', 'CNY']).optional(),
  custom: customConfigSchema.optional(),
  manual: manualConfigSchema.optional(),
});

export type StoredProviderConfig = z.infer<typeof providerConfigSchema>;

const appConfigSchema = z.object({
  location: z
    .object({
      name: z.string().default('Bến Cát'),
      lat: z.number().min(-90).max(90).default(11.15),
      lon: z.number().min(-180).max(180).default(106.6),
      timezone: z.string().default('Asia/Ho_Chi_Minh'),
    })
    .default({ name: 'Bến Cát', lat: 11.15, lon: 106.6, timezone: 'Asia/Ho_Chi_Minh' }),
  lhmUrl: z.string().default('http://127.0.0.1:8085/data.json'),
  powerActionsEnabled: z.boolean().default(true),
  providers: z.array(providerConfigSchema).default([]),
});

export type StoredAppConfig = z.infer<typeof appConfigSchema>;

const DEFAULT_CONFIG: StoredAppConfig = {
  location: {
    name: 'Bến Cát',
    lat: 11.15,
    lon: 106.6,
    timezone: 'Asia/Ho_Chi_Minh',
  },
  lhmUrl: 'http://127.0.0.1:8085/data.json',
  powerActionsEnabled: true,
  providers: [],
};

const DEFAULT_SCHEDULE: LocalScheduleItem[] = [
  {
    id: 'demo-work',
    title: 'Làm việc',
    time: '08:30',
    repeatDays: [1, 2, 3, 4, 5],
    sceneId: 'work',
    enabled: true,
  },
  {
    id: 'demo-porch',
    title: 'Bật đèn cổng khi hoàng hôn',
    time: '17:37',
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    sceneId: null,
    enabled: true,
  },
  {
    id: 'demo-sleep',
    title: 'Đi ngủ',
    time: '23:30',
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    sceneId: 'sleep',
    enabled: true,
  },
];

let configCache: StoredAppConfig | null = null;

function atomicWrite(filePath: string, content: string): void {
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, content, 'utf8');
  fs.renameSync(tmp, filePath);
}

export function loadConfig(): StoredAppConfig {
  if (configCache) return configCache;
  if (!fs.existsSync(CONFIG_PATH)) {
    configCache = structuredClone(DEFAULT_CONFIG);
    return configCache;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    configCache = appConfigSchema.parse(raw);
    return configCache;
  } catch {
    configCache = structuredClone(DEFAULT_CONFIG);
    return configCache;
  }
}

export function saveConfig(next: StoredAppConfig): StoredAppConfig {
  const validated = appConfigSchema.parse(next);
  configCache = validated;
  atomicWrite(CONFIG_PATH, JSON.stringify(validated, null, 2));
  return validated;
}

export function setEnvSecret(key: string, value: string | undefined): void {
  if (!/^[A-Z0-9_]+$/.test(key)) {
    throw new Error('Tên biến môi trường không hợp lệ');
  }
  const cleanVal = (value ?? '').replace(/[\r\n]/g, '').trim();
  if (cleanVal) {
    process.env[key] = cleanVal;
  } else {
    delete process.env[key];
  }

  let lines: string[] = [];
  if (fs.existsSync(ENV_PATH)) {
    lines = fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/);
  }
  let found = false;
  const updated = lines
    .map((line) => {
      if (line.startsWith(`${key}=`)) {
        found = true;
        return cleanVal ? `${key}=${cleanVal}` : '';
      }
      return line;
    })
    .filter((line, idx, arr) => {
      // Keep non-empty lines or intentional blank lines (avoid removing comments)
      return !(line === '' && arr[idx - 1] === '');
    });

  if (!found && cleanVal) {
    updated.push(`${key}=${cleanVal}`);
  }
  atomicWrite(ENV_PATH, updated.join('\n').trimEnd() + '\n');
}

export function getEnvSecret(key: string | undefined): string {
  if (!key) return '';
  return (process.env[key] ?? '').trim();
}

export function envKeyForProvider(type: Exclude<ProviderType, 'antigravity'>, id: string): string {
  const safeId = id.toUpperCase().replace(/[^A-Z0-9]/g, '_');
  switch (type) {
    case 'openrouter':
      return `OPENROUTER_API_KEY_${safeId}`;
    case 'deepseek':
      return `DEEPSEEK_API_KEY_${safeId}`;
    case 'openai':
      return `OPENAI_ADMIN_KEY_${safeId}`;
    case 'anthropic':
      return `ANTHROPIC_ADMIN_KEY_${safeId}`;
    case 'custom':
      return `CUSTOM_PROVIDER_KEY_${safeId}`;
    case 'manual':
      return '';
  }
}

export function toPublicConfig(hibernateEnabled: boolean): AppConfigPublic {
  const cfg = loadConfig();
  const ical = getEnvSecret('GOOGLE_CALENDAR_ICAL_URL');
  const yt = getEnvSecret('YOUTUBE_API_KEY');

  const providers: ProviderConfigPublic[] = cfg.providers.map((p) => {
    const keyVal = getEnvSecret(p.envKeyName);
    return {
      id: p.id,
      type: p.type,
      name: p.name,
      enabled: p.enabled,
      hasKey: Boolean(keyVal),
      maskedKey: maskSecret(keyVal),
      monthlyBudgetUsd: p.monthlyBudgetUsd,
      topUpAmount: p.topUpAmount,
      topUpCurrency: p.topUpCurrency,
      custom: p.custom as CustomProviderConfig | undefined,
      manual: p.manual as ManualProviderConfig | undefined,
    };
  });

  return {
    location: cfg.location,
    lhmUrl: cfg.lhmUrl,
    powerActionsEnabled: cfg.powerActionsEnabled,
    hasIcalUrl: Boolean(ical),
    maskedIcalUrl: maskSecret(ical),
    hasYoutubeApiKey: Boolean(yt),
    maskedYoutubeApiKey: maskSecret(yt),
    providers,
    hibernateEnabled,
    bindAddress: '127.0.0.1',
  };
}

export function loadSchedule(): LocalScheduleItem[] {
  if (!fs.existsSync(SCHEDULE_PATH)) {
    return structuredClone(DEFAULT_SCHEDULE);
  }
  try {
    const raw = JSON.parse(fs.readFileSync(SCHEDULE_PATH, 'utf8'));
    if (Array.isArray(raw)) return raw as LocalScheduleItem[];
    return structuredClone(DEFAULT_SCHEDULE);
  } catch {
    return structuredClone(DEFAULT_SCHEDULE);
  }
}

export function saveSchedule(items: LocalScheduleItem[]): LocalScheduleItem[] {
  atomicWrite(SCHEDULE_PATH, JSON.stringify(items, null, 2));
  return items;
}
