import type { ProviderUsage } from '../../shared/types.js';
import { computeNextReset } from './timeUtils.js';

export async function fetchOpenAiUsage(
  id: string,
  name: string,
  adminKey: string,
  monthlyBudgetUsd = 20
): Promise<ProviderUsage> {
  if (!adminKey) {
    throw new Error('Thiếu OpenAI Admin key');
  }
  const now = new Date();
  const monthStartSec = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 1000);

  let spentUsd = 0;
  let page: string | null = null;
  let guard = 0;

  do {
    const params = new URLSearchParams({
      start_time: String(monthStartSec),
      bucket_width: '1d',
      limit: '31',
    });
    if (page) params.set('page', page);

    const res = await fetch(`https://api.openai.com/v1/organization/costs?${params.toString()}`, {
      headers: { Authorization: `Bearer ${adminKey}` },
      signal: AbortSignal.timeout(8000),
    });

    if (res.status === 429) {
      const err = new Error('HTTP 429: Quá nhiều yêu cầu OpenAI');
      (err as Error & { status?: number }).status = 429;
      throw err;
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error('OpenAI yêu cầu Admin key (nếu không có, hãy dùng chế độ Manual)');
    }
    if (!res.ok) {
      throw new Error(`OpenAI HTTP ${res.status}`);
    }

    const json = (await res.json()) as {
      data?: Array<{
        results?: Array<{ amount?: { value?: number } }>;
        result?: Array<{ amount?: { value?: number } }>;
      }>;
      has_more?: boolean;
      next_page?: string | null;
    };

    for (const bucket of json.data ?? []) {
      const rows = bucket.results ?? bucket.result ?? [];
      for (const r of rows) {
        const val = r.amount?.value;
        if (typeof val === 'number' && Number.isFinite(val)) spentUsd += val;
      }
    }
    page = json.has_more && json.next_page ? json.next_page : null;
    guard += 1;
  } while (page && guard < 10);

  const budget = Math.max(0.01, monthlyBudgetUsd);
  const remaining = Math.max(0, budget - spentUsd);
  const remainingPct = Math.min(100, Math.max(0, (remaining / budget) * 100));

  return {
    id,
    type: 'openai',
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
