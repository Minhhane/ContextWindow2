import type { ProviderUsage, UsageWindow } from '../../shared/types.js';

export async function fetchOpenRouterUsage(
  id: string,
  name: string,
  apiKey: string
): Promise<ProviderUsage> {
  if (!apiKey) {
    throw new Error('Thiếu OpenRouter API key');
  }
  const headers = { Authorization: `Bearer ${apiKey}` };
  const [keyRes, creditsRes] = await Promise.all([
    fetch('https://openrouter.ai/api/v1/key', { headers, signal: AbortSignal.timeout(8000) }),
    fetch('https://openrouter.ai/api/v1/credits', { headers, signal: AbortSignal.timeout(8000) }).catch(
      () => null
    ),
  ]);

  if (keyRes.status === 429 || creditsRes?.status === 429) {
    const err = new Error('HTTP 429: Quá nhiều yêu cầu OpenRouter');
    (err as Error & { status?: number }).status = 429;
    throw err;
  }
  if (!keyRes.ok) {
    throw new Error(`OpenRouter HTTP ${keyRes.status}`);
  }

  const keyJson = (await keyRes.json()) as {
    data?: {
      limit?: number | null;
      limit_remaining?: number | null;
      usage?: number;
      limit_reset?: string | null;
    };
  };

  const windows: UsageWindow[] = [];
  const kd = keyJson.data;
  if (kd && typeof kd.limit === 'number' && kd.limit > 0) {
    const remaining =
      typeof kd.limit_remaining === 'number'
        ? Math.max(0, kd.limit_remaining)
        : Math.max(0, kd.limit - (kd.usage ?? 0));
    windows.push({
      id: `${id}-key`,
      label: kd.limit_reset ? `Key limit (${kd.limit_reset})` : 'Key limit',
      remaining,
      limit: kd.limit,
      remainingPct: Math.min(100, Math.max(0, (remaining / kd.limit) * 100)),
      unit: 'usd',
      source: 'live',
    });
  }

  if (creditsRes && creditsRes.ok) {
    const crJson = (await creditsRes.json()) as {
      data?: { total_credits?: number; total_usage?: number };
    };
    const total = crJson.data?.total_credits;
    const used = crJson.data?.total_usage ?? 0;
    if (typeof total === 'number' && total > 0) {
      const rem = Math.max(0, total - used);
      windows.push({
        id: `${id}-credits`,
        label: 'Account Credits',
        remaining: rem,
        limit: total,
        remainingPct: Math.min(100, Math.max(0, (rem / total) * 100)),
        unit: 'usd',
        source: 'live',
      });
    }
  }

  if (windows.length === 0) {
    windows.push({
      id: `${id}-usage`,
      label: 'Credit Usage',
      remainingPct: null,
      remaining: undefined,
      unit: 'usd',
      source: 'live',
    });
  }

  return {
    id,
    type: 'openrouter',
    name,
    source: 'live',
    windows,
    updatedAt: new Date().toISOString(),
    status: 'ok',
  };
}
