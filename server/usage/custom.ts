import type { CustomProviderConfig, ProviderUsage } from '../../shared/types.js';

export function getByJsonPath(obj: unknown, pathStr: string | undefined): unknown {
  if (!pathStr || !obj || typeof obj !== 'object') return undefined;
  const parts = pathStr
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .map((s) => s.trim())
    .filter(Boolean);

  let cur: unknown = obj;
  for (const part of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined;
    if (part === '__proto__' || part === 'constructor' || part === 'prototype') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

export async function fetchCustomUsage(
  id: string,
  name: string,
  cfg: CustomProviderConfig,
  apiKey: string
): Promise<ProviderUsage> {
  if (!cfg.url.startsWith('http://') && !cfg.url.startsWith('https://')) {
    throw new Error('URL Custom API phải bắt đầu bằng http:// hoặc https://');
  }

  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(cfg.headers || {})) {
    headers[k] = v.replaceAll('{{KEY}}', apiKey);
  }

  const res = await fetch(cfg.url, {
    method: cfg.method || 'GET',
    headers,
    body: cfg.method === 'POST' && cfg.body ? cfg.body : undefined,
    signal: AbortSignal.timeout(8000),
  });

  if (res.status === 429) {
    const err = new Error('HTTP 429: Quá nhiều yêu cầu Custom API');
    (err as Error & { status?: number }).status = 429;
    throw err;
  }
  if (!res.ok) {
    throw new Error(`Custom API HTTP ${res.status}`);
  }

  const json = await res.json();
  const rawVal = Number(getByJsonPath(json, cfg.remainingPath));
  const rawLimit = cfg.limitPath ? Number(getByJsonPath(json, cfg.limitPath)) : NaN;
  const rawReset = cfg.resetPath ? getByJsonPath(json, cfg.resetPath) : undefined;

  const hasVal = Number.isFinite(rawVal);
  const hasLimit = Number.isFinite(rawLimit) && rawLimit > 0;

  let remaining: number | undefined;
  let remainingPct: number | null = null;

  if (hasVal) {
    if (cfg.mode === 'used' && hasLimit) {
      remaining = Math.max(0, rawLimit - rawVal);
      remainingPct = Math.min(100, Math.max(0, (remaining / rawLimit) * 100));
    } else if (hasLimit) {
      remaining = Math.max(0, rawVal);
      remainingPct = Math.min(100, Math.max(0, (remaining / rawLimit) * 100));
    } else if (cfg.unit === 'pct') {
      remainingPct = Math.min(100, Math.max(0, rawVal));
    } else {
      remaining = rawVal;
    }
  }

  const resetAt =
    typeof rawReset === 'string' && !Number.isNaN(new Date(rawReset).getTime())
      ? new Date(rawReset).toISOString()
      : undefined;

  return {
    id,
    type: 'custom',
    name,
    source: 'live',
    windows: [
      {
        id: `${id}-custom`,
        label: 'Quota',
        remaining,
        limit: hasLimit ? rawLimit : undefined,
        remainingPct,
        unit: cfg.unit || 'usd',
        resetAt,
        source: 'live',
      },
    ],
    updatedAt: new Date().toISOString(),
    status: 'ok',
  };
}
