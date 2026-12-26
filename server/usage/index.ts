import type {
  CustomProviderConfig,
  DashboardAlert,
  ManualProviderConfig,
  ProviderUsage,
  UsageSnapshot,
} from '../../shared/types.js';
import { getEnvSecret, loadConfig, saveConfig, type StoredProviderConfig } from '../config.js';
import { AntigravityCollector } from './antigravity.js';
import { fetchOpenRouterUsage } from './openrouter.js';
import { fetchDeepSeekUsage } from './deepseek.js';
import { fetchOpenAiUsage } from './openai.js';
import { fetchAnthropicUsage } from './anthropic.js';
import { fetchCustomUsage } from './custom.js';
import { buildManualUsage } from './manual.js';
import { buildLiveRecommendation, computeNextReset, UsageSampleTracker } from './timeUtils.js';

const EXTERNAL_INTERVAL_MS = 5 * 60_000;

interface BackoffState {
  nextAllowedAt: number;
  delayMs: number;
}

export class UsageManager {
  private readonly agCollector = new AntigravityCollector();
  private readonly tracker = new UsageSampleTracker();
  private readonly providerCache = new Map<string, ProviderUsage>();
  private readonly lastExternalFetch = new Map<string, number>();
  private readonly backoff = new Map<string, BackoffState>();

  private computeLowestWindow(providers: ProviderUsage[]): UsageSnapshot['lowestWindow'] {
    let best: UsageSnapshot['lowestWindow'] = null;
    for (const p of providers) {
      if (p.status !== 'ok' && p.status !== 'stale') continue;
      for (const w of p.windows) {
        if (w.remainingPct === null || !Number.isFinite(w.remainingPct)) continue;
        if (!best || w.remainingPct < best.remainingPct) {
          best = {
            providerId: p.id,
            providerName: p.name,
            label: w.label,
            remainingPct: w.remainingPct,
            source: p.source,
            resetAt: w.resetAt,
          };
        }
      }
    }
    return best;
  }

  private async fetchSingleProvider(p: StoredProviderConfig): Promise<ProviderUsage> {
    const key = getEnvSecret(p.envKeyName);
    switch (p.type) {
      case 'openrouter':
        return fetchOpenRouterUsage(p.id, p.name, key);
      case 'deepseek':
        return fetchDeepSeekUsage(p.id, p.name, key, p.topUpAmount, p.topUpCurrency);
      case 'openai':
        return fetchOpenAiUsage(p.id, p.name, key, p.monthlyBudgetUsd);
      case 'anthropic':
        return fetchAnthropicUsage(p.id, p.name, key, p.monthlyBudgetUsd);
      case 'custom':
        if (!p.custom) throw new Error('Thiếu cấu hình Custom API');
        return fetchCustomUsage(p.id, p.name, p.custom as CustomProviderConfig, key);
      case 'manual': {
        if (!p.manual) throw new Error('Thiếu cấu hình Manual');
        const res = buildManualUsage(p.id, p.name, p.manual as ManualProviderConfig);
        if (res.rolledOver) {
          const cfg = loadConfig();
          const target = cfg.providers.find((x) => x.id === p.id);
          if (target?.manual) {
            target.manual.used = 0;
            target.manual.nextResetAt = res.nextResetAt;
            saveConfig(cfg);
          }
        }
        return res.usage;
      }
    }
  }

  async testConnection(
    draft: Partial<StoredProviderConfig> & { type: StoredProviderConfig['type']; apiKey?: string }
  ): Promise<{ ok: boolean; summary: string; error?: string }> {
    try {
      const existingKey = draft.id
        ? getEnvSecret(loadConfig().providers.find((x) => x.id === draft.id)?.envKeyName)
        : '';
      const key = (draft.apiKey || existingKey || '').trim();
      const name = draft.name || draft.type;

      let usage: ProviderUsage;
      switch (draft.type) {
        case 'openrouter':
          usage = await fetchOpenRouterUsage('test', name, key);
          break;
        case 'deepseek':
          usage = await fetchDeepSeekUsage('test', name, key, draft.topUpAmount, draft.topUpCurrency);
          break;
        case 'openai':
          usage = await fetchOpenAiUsage('test', name, key, draft.monthlyBudgetUsd);
          break;
        case 'anthropic':
          usage = await fetchAnthropicUsage('test', name, key, draft.monthlyBudgetUsd);
          break;
        case 'custom':
          if (!draft.custom) throw new Error('Thiếu cấu hình URL/path');
          usage = await fetchCustomUsage('test', name, draft.custom as CustomProviderConfig, key);
          break;
        case 'manual': {
          if (!draft.manual) throw new Error('Thiếu cấu hình Manual');
          const manualCfg = draft.manual as ManualProviderConfig;
          const resetMs = manualCfg.nextResetAt ? new Date(manualCfg.nextResetAt).getTime() : NaN;
          const normalizedManual: ManualProviderConfig = {
            ...manualCfg,
            nextResetAt:
              Number.isFinite(resetMs) && resetMs > Date.now()
                ? manualCfg.nextResetAt
                : computeNextReset(manualCfg.resetCycle, Date.now(), manualCfg.customHours),
          };
          usage = buildManualUsage('test', name, normalizedManual).usage;
          break;
        }
      }

      const w = usage.windows[0];
      const pct = w?.remainingPct !== null && w?.remainingPct !== undefined ? `${Math.round(w.remainingPct)}%` : '--';
      const amt =
        w?.remaining !== undefined
          ? ` (${w.unit === 'cny' ? '¥' : w.unit === 'usd' ? '$' : ''}${w.remaining.toFixed(2)})`
          : '';
      return {
        ok: true,
        summary: `Kết nối thành công: ${w?.label || 'Quota'} còn ${pct}${amt}`,
      };
    } catch (err) {
      return {
        ok: false,
        summary: '',
        error: err instanceof Error ? err.message : 'Kết nối thất bại',
      };
    }
  }

  async collect(forceExternal = false): Promise<{ snapshot: UsageSnapshot; newAlerts: DashboardAlert[] }> {
    const now = Date.now();
    const cfg = loadConfig();

    // Always poll Antigravity when collect() runs (60s cadence)
    const ag = await this.agCollector.collect();
    this.providerCache.set('antigravity', ag);

    // Prune deleted providers from cache
    const validIds = new Set(['antigravity', ...cfg.providers.map((p) => p.id)]);
    for (const key of this.providerCache.keys()) {
      if (!validIds.has(key)) {
        this.providerCache.delete(key);
        this.lastExternalFetch.delete(key);
        this.backoff.delete(key);
      }
    }

    // External providers (5 min cadence, or immediately on manual/change)
    await Promise.all(
      cfg.providers
        .filter((p) => p.enabled)
        .map(async (p) => {
          if (p.type === 'manual') {
            const res = await this.fetchSingleProvider(p);
            this.providerCache.set(p.id, res);
            return;
          }

          const bo = this.backoff.get(p.id);
          if (!forceExternal && bo && now < bo.nextAllowedAt) {
            return;
          }

          const last = this.lastExternalFetch.get(p.id) ?? 0;
          if (!forceExternal && now - last < EXTERNAL_INTERVAL_MS && this.providerCache.has(p.id)) {
            return;
          }

          try {
            const usage = await this.fetchSingleProvider(p);
            this.providerCache.set(p.id, usage);
            this.lastExternalFetch.set(p.id, now);
            this.backoff.delete(p.id);
          } catch (err) {
            const is429 =
              (err as { status?: number })?.status === 429 ||
              (err instanceof Error && /429/.test(err.message));
            if (is429) {
              const prevDelay = this.backoff.get(p.id)?.delayMs ?? EXTERNAL_INTERVAL_MS;
              const nextDelay = Math.min(30 * 60_000, prevDelay * 2);
              this.backoff.set(p.id, {
                delayMs: nextDelay,
                nextAllowedAt: now + nextDelay,
              });
            }
            const msg = err instanceof Error ? err.message : 'Lỗi kết nối provider';
            const prev = this.providerCache.get(p.id);
            this.providerCache.set(p.id, {
              id: p.id,
              type: p.type,
              name: p.name,
              source: p.type === 'openai' || p.type === 'anthropic' ? 'estimated' : 'live',
              windows: prev?.windows ?? [],
              updatedAt: prev?.updatedAt ?? new Date(now).toISOString(),
              status: 'error',
              error: is429 ? `${msg} (tự giãn chu kỳ)` : msg,
              rateLimitedUntil: is429
                ? new Date(this.backoff.get(p.id)!.nextAllowedAt).toISOString()
                : undefined,
            });
          }
        })
    );

    const providers = [
      ag,
      ...cfg.providers.map((p) => this.providerCache.get(p.id)).filter((x): x is ProviderUsage => Boolean(x)),
    ];

    // Record RAM samples for exhaustion estimation (>=30m rule)
    for (const p of providers) {
      if (p.status !== 'ok') continue;
      if (p.groups && p.groups.length > 0) {
        for (const g of p.groups) {
          for (const w of g.windows) {
            w.estimatedExhaustAt = this.tracker.recordAndEstimate(
              `${p.id}:${g.id}:${w.id}`,
              w.remainingPct,
              now
            );
          }
        }
      }
      for (const w of p.windows) {
        w.estimatedExhaustAt = this.tracker.recordAndEstimate(`${p.id}:${w.id}`, w.remainingPct, now);
      }
    }

    const newAlerts = this.tracker.checkThresholdAlerts(providers);

    return {
      newAlerts,
      snapshot: {
        providers,
        recommendation: buildLiveRecommendation(providers),
        lowestWindow: this.computeLowestWindow(providers),
        fetchedAt: new Date(now).toISOString(),
      },
    };
  }
}
