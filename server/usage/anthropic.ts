import type { ProviderUsage } from '../../shared/types.js';
import { computeNextReset } from './timeUtils.js';

export async function fetchAnthropicUsage(
  id: string,
  name: string,
  adminKey: string,
  monthlyBudgetUsd = 20
): Promise<ProviderUsage> {
  if (!adminKey) {
    throw new Error('Thiếu Anthropic Admin key');
  }
  const now = new Date();
  const monthStartIso = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();

  let spentUsd = 0;
  let page: string | null = null;
  let guard = 0;

  do {
    const params = new URLSearchParams({
      starting_at: monthStartIso,
      bucket_width: '1d',
      limit: '31',
    });
    if (page) params.set('page', page);

    const res = await fetch(`https://api.anthropic.com/v1/organizations/cost_report?${params.toString()}`, {
      headers: {
        'x-api-key': adminKey,
        'anthropic-version': '2023-06-01',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (res.status === 429) {
      const err = new Error('HTTP 429: Quá nhiều yêu cầu Anthropic');
      (err as Error & { status?: number }).status = 429;
      throw err;
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error('Anthropic yêu cầu Admin key (nếu không có, hãy dùng chế độ Manual)');
    }
    if (!res.ok) {
      throw new Error(`Anthropic HTTP ${res.status}`);
    }

    const json = (await res.json()) as {
      data?: Array<{
        cost?: string | number;
        amount?: string | number;
        results?: Array<{ amount?: string | number; cost?: string | number }>;
      }>;
      has_more?: boolean;
      next_page?: string | null;
      page?: string | null;
    };

    const parseAmountToUsd = (row: { cost?: string | number; amount?: string | number }): number => {
      // Legacy cost_report `cost` / `amount` in cents as decimal string
      if (row.cost !== undefined) {
        const n = Number(row.cost);
        return Number.isFinite(n) ? n / 100 : 0;
      }
      if (row.amount !== undefined) {
        const n = Number(row.amount);
        return Number.isFinite(n) ? n / 100 : 0;
      }
      return 0;
    };

    for (const bucket of json.data ?? []) {
      if (Array.isArray(bucket.results)) {
        for (const r of bucket.results) spentUsd += parseAmountToUsd(r);
      } else {
        spentUsd += parseAmountToUsd(bucket);
      }
    }
    page = json.has_more ? json.next_page || json.page || null : null;
    guard += 1;
  } while (page && guard < 10);

  const budget = Math.max(0.01, monthlyBudgetUsd);
  const remaining = Math.max(0, budget - spentUsd);
  const remainingPct = Math.min(100, Math.max(0, (remaining / budget) * 100));

  return {
    id,
    type: 'anthropic',
    name,
    source: 'estimated',
    windows: [
      {
        id: `${id}-monthly`,
        label: 'Monthly budget',
        remaining,
        limit: budget,
        remainingPct,
        unit: 'usd',
        resetAt: computeNextReset('monthly', now.getTime()),
        source: 'estimated',
      },
    ],
    updatedAt: now.toISOString(),
    status: 'ok',
  };
}
