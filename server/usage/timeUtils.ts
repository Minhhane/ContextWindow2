import type { DashboardAlert, ProviderUsage, UsageWindow } from '../../shared/types.js';

export interface SamplePoint {
  ts: number;
  remainingPct: number;
}

const MAX_SAMPLES_PER_WINDOW = 180; // 3 hours of 60s samples
const MIN_HISTORY_MS_FOR_ESTIMATE = 30 * 60_000; // 30 minutes
const THRESHOLDS = [20, 10, 0] as const;

export function formatResetCountdown(iso: string | undefined, nowMs = Date.now()): string | null {
  if (!iso) return null;
  const target = new Date(iso).getTime();
  if (!Number.isFinite(target)) return null;
  const diffMs = target - nowMs;
  if (diffMs <= 0) return 'Resetting soon';
  const totalMin = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMin / (60 * 24));
  const hours = Math.floor((totalMin % (60 * 24)) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `Resets in ${days}d ${hours}h`;
  if (hours > 0) return `Resets in ${hours}h ${mins}m`;
  if (mins > 0) return `Resets in ${mins}m`;
  return 'Resets in <1m';
}

export function computeNextReset(
  cycle: '5h' | 'daily' | 'weekly' | 'monthly' | 'custom_hours',
  fromMs = Date.now(),
  customHours = 24
): string {
  const d = new Date(fromMs);
  switch (cycle) {
    case '5h':
      return new Date(fromMs + 5 * 3600_000).toISOString();
    case 'daily': {
      d.setHours(24, 0, 0, 0);
      return d.toISOString();
    }
    case 'weekly': {
      const daysUntilMon = (8 - d.getDay()) % 7 || 7;
      d.setDate(d.getDate() + daysUntilMon);
      d.setHours(0, 0, 0, 0);
      return d.toISOString();
    }
    case 'monthly': {
      return new Date(d.getFullYear(), d.getMonth() + 1, 1, 0, 0, 0, 0).toISOString();
    }
    case 'custom_hours':
      return new Date(fromMs + Math.max(1, customHours) * 3600_000).toISOString();
  }
}

export function advanceResetIfExpired(
  currentResetIso: string | undefined,
  cycle: '5h' | 'daily' | 'weekly' | 'monthly' | 'custom_hours',
  customHours = 24,
  nowMs = Date.now()
): { nextResetAt: string; rolledOver: boolean } {
  const curMs = currentResetIso ? new Date(currentResetIso).getTime() : NaN;
  if (Number.isFinite(curMs) && curMs > nowMs) {
    return { nextResetAt: currentResetIso!, rolledOver: false };
  }
  return {
    nextResetAt: computeNextReset(cycle, nowMs, customHours),
    rolledOver: Number.isFinite(curMs),
  };
}

/**
 * Estimates ISO timestamp when remainingPct reaches 0 based on linear burn rate
 * from RAM samples. Returns null unless >=30 minutes of history exist and remainingPct
 * is strictly decreasing.
 */
export function estimateExhaustionTime(
  samples: SamplePoint[],
  nowMs = Date.now()
): string | null {
  if (samples.length < 2) return null;
  const first = samples[0];
  const last = samples[samples.length - 1];
  const spanMs = last.ts - first.ts;
  if (spanMs < MIN_HISTORY_MS_FOR_ESTIMATE) return null;

  const dropPct = first.remainingPct - last.remainingPct;
  if (dropPct <= 0.2) return null; // Flat or refilled/rising

  const currentPct = last.remainingPct;
  if (currentPct <= 0) return new Date(nowMs).toISOString();

  const ratePctPerMs = dropPct / spanMs;
  const msRemaining = currentPct / ratePctPerMs;
  // Cap wildly distant predictions (>14 days) as unhelpful noise
  if (msRemaining > 14 * 24 * 3600_000) return null;

  return new Date(last.ts + msRemaining).toISOString();
}

export class UsageSampleTracker {
  private readonly history = new Map<string, SamplePoint[]>();
  private readonly firedAlerts = new Set<string>();

  recordAndEstimate(key: string, remainingPct: number | null, ts = Date.now()): string | null {
    if (remainingPct === null || !Number.isFinite(remainingPct)) return null;
    const arr = this.history.get(key) ?? [];

    // Reset history if quota jumped up (reset cycle rolled over)
    if (arr.length > 0 && remainingPct > arr[arr.length - 1].remainingPct + 3) {
      arr.length = 0;
    }

    arr.push({ ts, remainingPct });
    if (arr.length > MAX_SAMPLES_PER_WINDOW) {
      arr.splice(0, arr.length - MAX_SAMPLES_PER_WINDOW);
    }
    this.history.set(key, arr);

    return estimateExhaustionTime(arr, ts);
  }

  checkThresholdAlerts(providers: ProviderUsage[], nowIso = new Date().toISOString()): DashboardAlert[] {
    const newAlerts: DashboardAlert[] = [];

    for (const p of providers) {
      if (p.status !== 'ok') continue;
      const allWindows: Array<{ groupLabel?: string; w: UsageWindow }> = [];
      if (p.groups && p.groups.length > 0) {
        for (const g of p.groups) {
          for (const w of g.windows) allWindows.push({ groupLabel: g.displayName, w });
        }
      } else {
        for (const w of p.windows) allWindows.push({ w });
      }

      for (const { groupLabel, w } of allWindows) {
        if (w.remainingPct === null || !Number.isFinite(w.remainingPct)) continue;
        const cycleKey = w.resetAt || 'no-reset';

        for (const threshold of THRESHOLDS) {
          if (w.remainingPct <= threshold) {
            const dedupeKey = `${p.id}::${w.id}::${cycleKey}::${threshold}`;
            if (!this.firedAlerts.has(dedupeKey)) {
              this.firedAlerts.add(dedupeKey);
              const labelPrefix = groupLabel ? `${groupLabel} · ${w.label}` : `${p.name} · ${w.label}`;
              newAlerts.push({
                id: `usage-${dedupeKey}-${Math.floor(Date.now() / 1000)}`,
                kind: 'usage',
                severity: threshold === 0 ? 'danger' : 'warning',
                title:
                  threshold === 0
                    ? `Đã hết quota: ${labelPrefix}`
                    : `Quota thấp (${Math.round(w.remainingPct)}%): ${labelPrefix}`,
                body: w.resetAt
                  ? `Đã chạm mốc ≤ ${threshold}%. ${formatResetCountdown(w.resetAt) || ''}`.trim()
                  : `Đã chạm mốc ≤ ${threshold}%.`,
                createdAt: nowIso,
                read: false,
              });
            }
            break; // Fire only the lowest crossed threshold on this tick
          }
        }
      }
    }

    // Bound dedupe set
    if (this.firedAlerts.size > 500) {
      const keep = Array.from(this.firedAlerts).slice(-250);
      this.firedAlerts.clear();
      for (const k of keep) this.firedAlerts.add(k);
    }

    return newAlerts;
  }

  getHistorySize(): number {
    let total = 0;
    for (const arr of this.history.values()) total += arr.length;
    return total;
  }
}

export function buildLiveRecommendation(providers: ProviderUsage[]): string | null {
  const snippets: string[] = [];
  for (const p of providers) {
    if (p.source !== 'live' || p.status !== 'ok') continue;
    if (p.groups && p.groups.length > 0) {
      for (const g of p.groups) {
        const weekly = g.windows.find((w) => /week/i.test(w.id) || /week/i.test(w.label));
        const pick = weekly ?? g.windows[0];
        if (!pick || pick.remainingPct === null) continue;
        const shortName = g.displayName
          .replace(/\s+and\s+GPT\s+models$/i, '')
          .replace(/\s+models$/i, '');
        const winText = weekly ? ' tuần' : '';
        snippets.push(`${shortName} còn ${Math.round(pick.remainingPct)}%${winText}`);
      }
    } else if (p.windows.length > 0) {
      const w = p.windows[0];
      if (w.remainingPct !== null) {
        snippets.push(`${p.name} còn ${Math.round(w.remainingPct)}%`);
      }
    }
  }
  if (snippets.length === 0) return null;
  return snippets.slice(0, 3).join(', ');
}
