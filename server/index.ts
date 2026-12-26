import crypto from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';

// Prefer IPv4 first on Windows so outbound HTTPS APIs (e.g. Open-Meteo) do not stall on IPv6
dns.setDefaultResultOrder('ipv4first');
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import { z } from 'zod';
import type { LocalScheduleItem, SceneId } from '../shared/types.js';
import {
  envKeyForProvider,
  getEnvSecret,
  loadConfig,
  loadSchedule,
  saveConfig,
  saveSchedule,
  setEnvSecret,
  type StoredProviderConfig,
} from './config.js';
import {
  getSessionToken,
  isAllowedHost,
  isAllowedOrigin,
  requireSessionToken,
} from './security.js';
import { DashboardHub } from './hub.js';
import { deviceAdapter } from './devices/adapter.js';
import { executePowerAction, type PowerAction } from './actions/power.js';
import { computeNextReset } from './usage/timeUtils.js';

const isDevFlag = process.argv.includes('--dev');
const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT || (isDevFlag ? 4174 : 4173));

const app = Fastify({ logger: false });
const hub = new DashboardHub();

// Strict Host & Origin validation for HTTP + WS upgrade
app.addHook('onRequest', async (req, reply) => {
  if (!isAllowedHost(req.headers.host)) {
    return reply.code(403).send({ error: 'Host không được phép' });
  }
  const origin = req.headers.origin;
  if (origin && !isAllowedOrigin(origin)) {
    return reply.code(403).send({ error: 'Origin không được phép' });
  }
});

await app.register(fastifyWebsocket);

// Session token endpoint (only reachable from allowed local Host/Origin)
app.get('/api/session', async () => {
  return { token: getSessionToken() };
});

// WebSocket endpoint
app.get('/ws', { websocket: true }, (socket, req) => {
  if (!isAllowedHost(req.headers.host) || !isAllowedOrigin(req.headers.origin)) {
    socket.close(1008, 'Forbidden');
    return;
  }
  hub.addClient(socket);
});

// Manual refresh triggers
app.post('/api/refresh/:topic', { preHandler: requireSessionToken }, async (req) => {
  const { topic } = req.params as { topic: string };
  if (topic === 'pc') await hub.runPc();
  else if (topic === 'weather') await hub.runWeather();
  else if (topic === 'calendar') await hub.runCalendar(true);
  else if (topic === 'usage') await hub.runUsage(true);
  else await hub.refreshAll();
  return { ok: true };
});

// Demo Devices & Scenes
app.post('/api/devices/state', { preHandler: requireSessionToken }, async (req) => {
  const patch = (req.body || {}) as Record<string, unknown>;
  const next = await deviceAdapter.setState(patch);
  hub.publishDevices(next);
  return { ok: true, state: next };
});

const sceneSchema = z.object({
  sceneId: z.enum(['work', 'game', 'movie', 'sleep', 'away', 'lights_off']),
});

app.post('/api/devices/scene', { preHandler: requireSessionToken }, async (req, reply) => {
  const parsed = sceneSchema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Scene không hợp lệ' });
  const { state, effect } = await deviceAdapter.applyScene(parsed.data.sceneId as SceneId);
  hub.publishDevices(state);
  if (effect) hub.broadcastSceneEffect(effect);
  return { ok: true, state };
});

// Power Actions (fixed allowlist only)
app.post('/api/power/:action', { preHandler: requireSessionToken }, async (req, reply) => {
  const { action } = req.params as { action: string };
  if (!['lock', 'sleep', 'shutdown', 'cancelShutdown'].includes(action)) {
    return reply.code(400).send({ error: 'Hành động nguồn không hợp lệ' });
  }
  try {
    const status = await executePowerAction(
      action as PowerAction,
      loadConfig().powerActionsEnabled,
      (s) => hub.broadcastShutdown(s)
    );
    return { ok: true, shutdown: status };
  } catch (err) {
    return reply.code(400).send({
      error: err instanceof Error ? err.message : 'Không thể thực thi lệnh nguồn',
    });
  }
});

// Config (Settings)
const configUpdateSchema = z.object({
  location: z
    .object({
      name: z.string().min(1),
      lat: z.number().min(-90).max(90),
      lon: z.number().min(-180).max(180),
      timezone: z.string().default('Asia/Ho_Chi_Minh'),
    })
    .optional(),
  lhmUrl: z.string().optional(),
  powerActionsEnabled: z.boolean().optional(),
  icalUrl: z.string().optional(),
  youtubeApiKey: z.string().optional(),
});

app.put('/api/config', { preHandler: requireSessionToken }, async (req, reply) => {
  const parsed = configUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return reply.code(400).send({ error: 'Dữ liệu cài đặt không hợp lệ' });
  }
  const cur = loadConfig();
  const next = {
    ...cur,
    location: parsed.data.location ?? cur.location,
    lhmUrl: parsed.data.lhmUrl !== undefined ? parsed.data.lhmUrl : cur.lhmUrl,
    powerActionsEnabled:
      parsed.data.powerActionsEnabled !== undefined
        ? parsed.data.powerActionsEnabled
        : cur.powerActionsEnabled,
  };
  saveConfig(next);

  if (parsed.data.icalUrl) setEnvSecret('GOOGLE_CALENDAR_ICAL_URL', parsed.data.icalUrl);
  if (parsed.data.youtubeApiKey) setEnvSecret('YOUTUBE_API_KEY', parsed.data.youtubeApiKey);

  hub.publishConfig();
  void hub.runWeather();
  if (parsed.data.icalUrl) void hub.runCalendar(true);
  return { ok: true };
});

// Local Schedule CRUD
const scheduleInputSchema = z.object({
  title: z.string().min(1).max(140),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  date: z.string().optional(),
  repeatDays: z.array(z.number().min(0).max(6)).default([]),
  sceneId: z.enum(['work', 'game', 'movie', 'sleep', 'away', 'lights_off']).nullable().optional(),
  description: z.string().optional(),
  enabled: z.boolean().default(true),
});

app.get('/api/schedule', async () => ({ items: loadSchedule() }));

app.post('/api/schedule', { preHandler: requireSessionToken }, async (req, reply) => {
  const parsed = scheduleInputSchema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Lịch không hợp lệ' });
  const items = loadSchedule();
  const item: LocalScheduleItem = {
    id: crypto.randomBytes(6).toString('hex'),
    ...parsed.data,
    sceneId: parsed.data.sceneId ?? null,
  };
  items.push(item);
  saveSchedule(items);
  await hub.runCalendar(false);
  return { ok: true, item };
});

app.put('/api/schedule/:id', { preHandler: requireSessionToken }, async (req, reply) => {
  const { id } = req.params as { id: string };
  const parsed = scheduleInputSchema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Lịch không hợp lệ' });
  const items = loadSchedule();
  const idx = items.findIndex((x) => x.id === id);
  if (idx === -1) return reply.code(404).send({ error: 'Không tìm thấy sự kiện' });
  items[idx] = { ...items[idx], ...parsed.data, sceneId: parsed.data.sceneId ?? null };
  saveSchedule(items);
  await hub.runCalendar(false);
  return { ok: true, item: items[idx] };
});

app.delete('/api/schedule/:id', { preHandler: requireSessionToken }, async (req, reply) => {
  const { id } = req.params as { id: string };
  const items = loadSchedule();
  const next = items.filter((x) => x.id !== id);
  if (next.length === items.length) return reply.code(404).send({ error: 'Không tìm thấy sự kiện' });
  saveSchedule(next);
  await hub.runCalendar(false);
  return { ok: true };
});

// AI Providers CRUD + Test Connection
const providerBodySchema = z.object({
  id: z.string().optional(),
  type: z.enum(['openrouter', 'deepseek', 'openai', 'anthropic', 'custom', 'manual']),
  name: z.string().min(1).max(80),
  enabled: z.boolean().default(true),
  apiKey: z.string().optional(),
  monthlyBudgetUsd: z.number().positive().optional(),
  topUpAmount: z.number().positive().optional(),
  topUpCurrency: z.enum(['USD', 'CNY']).optional(),
  custom: z
    .object({
      url: z.string().url(),
      method: z.enum(['GET', 'POST']).default('GET'),
      headers: z.record(z.string()).default({}),
      body: z.string().optional(),
      remainingPath: z.string().min(1),
      limitPath: z.string().optional(),
      resetPath: z.string().optional(),
      unit: z.enum(['usd', 'cny', 'tokens', 'requests', 'pct']).optional(),
      mode: z.enum(['remaining', 'used']).optional(),
    })
    .optional(),
  manual: z
    .object({
      limit: z.number().positive(),
      used: z.number().min(0),
      unit: z.enum(['usd', 'cny', 'tokens', 'requests', 'pct']),
      resetCycle: z.enum(['5h', 'daily', 'weekly', 'monthly', 'custom_hours']),
      customHours: z.number().positive().optional(),
      nextResetAt: z.string(),
    })
    .optional(),
});

app.post('/api/providers/test', { preHandler: requireSessionToken }, async (req, reply) => {
  const parsed = providerBodySchema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ ok: false, error: 'Thông tin provider chưa hợp lệ' });
  const result = await hub.usageManager.testConnection(parsed.data);
  return result;
});

app.post('/api/providers', { preHandler: requireSessionToken }, async (req, reply) => {
  const parsed = providerBodySchema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Thông tin provider không hợp lệ' });

  const id = crypto.randomBytes(5).toString('hex');
  const envKeyName = parsed.data.type === 'manual' ? undefined : envKeyForProvider(parsed.data.type, id);
  if (envKeyName && parsed.data.apiKey) {
    setEnvSecret(envKeyName, parsed.data.apiKey);
  }

  const manual = parsed.data.manual
    ? {
        ...parsed.data.manual,
        nextResetAt: computeNextReset(
          parsed.data.manual.resetCycle,
          Date.now(),
          parsed.data.manual.customHours
        ),
      }
    : undefined;

  const entry: StoredProviderConfig = {
    id,
    type: parsed.data.type,
    name: parsed.data.name,
    enabled: parsed.data.enabled,
    envKeyName,
    monthlyBudgetUsd: parsed.data.monthlyBudgetUsd,
    topUpAmount: parsed.data.topUpAmount,
    topUpCurrency: parsed.data.topUpCurrency,
    custom: parsed.data.custom,
    manual,
  };

  const cfg = loadConfig();
  cfg.providers.push(entry);
  saveConfig(cfg);
  hub.publishConfig();
  await hub.runUsage(true);
  return { ok: true, id };
});

app.put('/api/providers/:id', { preHandler: requireSessionToken }, async (req, reply) => {
  const { id } = req.params as { id: string };
  const parsed = providerBodySchema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Thông tin provider không hợp lệ' });

  const cfg = loadConfig();
  const idx = cfg.providers.findIndex((p) => p.id === id);
  if (idx === -1) return reply.code(404).send({ error: 'Không tìm thấy provider' });

  const existing = cfg.providers[idx];
  const envKeyName = existing.envKeyName || (existing.type !== 'manual' ? envKeyForProvider(existing.type, id) : undefined);
  if (envKeyName && parsed.data.apiKey) {
    setEnvSecret(envKeyName, parsed.data.apiKey);
  }

  cfg.providers[idx] = {
    ...existing,
    name: parsed.data.name,
    enabled: parsed.data.enabled,
    envKeyName,
    monthlyBudgetUsd: parsed.data.monthlyBudgetUsd,
    topUpAmount: parsed.data.topUpAmount,
    topUpCurrency: parsed.data.topUpCurrency,
    custom: parsed.data.custom,
    manual: parsed.data.manual
      ? {
          ...parsed.data.manual,
          nextResetAt:
            existing.manual?.resetCycle === parsed.data.manual.resetCycle
              ? existing.manual.nextResetAt
              : computeNextReset(
                  parsed.data.manual.resetCycle,
                  Date.now(),
                  parsed.data.manual.customHours
                ),
        }
      : existing.manual,
  };
  saveConfig(cfg);
  hub.publishConfig();
  await hub.runUsage(true);
  return { ok: true };
});

app.delete('/api/providers/:id', { preHandler: requireSessionToken }, async (req, reply) => {
  const { id } = req.params as { id: string };
  const cfg = loadConfig();
  const target = cfg.providers.find((p) => p.id === id);
  if (!target) return reply.code(404).send({ error: 'Không tìm thấy provider' });
  if (target.envKeyName) setEnvSecret(target.envKeyName, undefined);
  cfg.providers = cfg.providers.filter((p) => p.id !== id);
  saveConfig(cfg);
  hub.publishConfig();
  await hub.runUsage(true);
  return { ok: true };
});

// Optional YouTube Data API search
app.get('/api/youtube/search', async (req, reply) => {
  const key = getEnvSecret('YOUTUBE_API_KEY');
  if (!key) {
    return reply.code(400).send({ error: 'Chưa cấu hình YOUTUBE_API_KEY trong Settings/.env' });
  }
  const { q } = (req.query || {}) as { q?: string };
  if (!q || !q.trim()) return { items: [] };
  const url =
    `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=6` +
    `&q=${encodeURIComponent(q.trim())}&key=${encodeURIComponent(key)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return reply.code(res.status).send({ error: `YouTube API HTTP ${res.status}` });
  const json = (await res.json()) as {
    items?: Array<{
      id?: { videoId?: string };
      snippet?: {
        title?: string;
        channelTitle?: string;
        thumbnails?: { default?: { url?: string }; medium?: { url?: string } };
      };
    }>;
  };
  return {
    items: (json.items ?? [])
      .filter((i) => i.id?.videoId)
      .map((i) => ({
        videoId: i.id!.videoId!,
        title: i.snippet?.title || 'Video',
        channel: i.snippet?.channelTitle || '',
        thumb: i.snippet?.thumbnails?.medium?.url || i.snippet?.thumbnails?.default?.url || '',
      })),
  };
});

// Serve built frontend static files (production)
const webDistPath = path.join(process.cwd(), 'web/dist');
if (fs.existsSync(path.join(webDistPath, 'index.html'))) {
  await app.register(fastifyStatic, {
    root: webDistPath,
    prefix: '/',
  });
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/') || req.url.startsWith('/ws')) {
      return reply.code(404).send({ error: 'Not found' });
    }
    return reply.sendFile('index.html');
  });
}

await hub.bootstrap();
try {
  await app.listen({ host: HOST, port: PORT });
  console.log(`[Dashboard Server] Running on http://${HOST}:${PORT}`);
} catch (err) {
  if ((err as NodeJS.ErrnoException)?.code === 'EADDRINUSE') {
    console.error(
      `[Dashboard Server] Cổng ${PORT} đang được sử dụng — có thể Dashboard đã chạy sẵn tại http://localhost:${PORT}. Hãy mở trực tiếp hoặc tắt tiến trình cũ rồi thử lại.`
    );
  } else {
    console.error('[Dashboard Server] Không thể khởi động server:', err);
  }
  process.exit(1);
}
