import type { ProviderUsage } from '../../shared/types.js';

export async function fetchDeepSeekUsage(
  id: string,
  name: string,
  apiKey: string,
  topUpAmount?: number,
  preferredCurrency?: 'USD' | 'CNY'
): Promise<ProviderUsage> {
  if (!apiKey) {
    throw new Error('Thiếu DeepSeek API key');
  }
  const res = await fetch('https://api.deepseek.com/user/balance', {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 429) {
    const err = new Error('HTTP 429: Quá nhiều yêu cầu DeepSeek');
    (err as Error & { status?: number }).status = 429;
    throw err;
  }
  if (!res.ok) {
    throw new Error(`DeepSeek HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    is_available?: boolean;
    balance_infos?: Array<{
      currency?: string;
      total_balance?: string;
      granted_balance?: string;
      topped_up_balance?: string;
    }>;
  };

  const infos = json.balance_infos ?? [];
  const chosen =
    infos.find((b) => preferredCurrency && b.currency?.toUpperCase() === preferredCurrency) ??
    infos[0];

  const remaining = chosen ? Number(chosen.total_balance) : NaN;
  const unit = chosen?.currency?.toUpperCase() === 'CNY' ? 'cny' : 'usd';
  const hasValidRem = Number.isFinite(remaining);
  const remainingPct =
    hasValidRem && topUpAmount && topUpAmount > 0
      ? Math.min(100, Math.max(0, (remaining / topUpAmount) * 100))
      : null;

  return {
    id,
    type: 'deepseek',
    name,
    source: 'live',
    windows: [
      {
        id: `${id}-balance`,
        label: 'Balance',
        remaining: hasValidRem ? remaining : undefined,
        limit: topUpAmount && topUpAmount > 0 ? topUpAmount : undefined,
        remainingPct,
        unit,
        source: 'live',
      },
    ],
    updatedAt: new Date().toISOString(),
    status: 'ok',
  };
}
