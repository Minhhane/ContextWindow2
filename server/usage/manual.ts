import type { ManualProviderConfig, ProviderUsage } from '../../shared/types.js';
import { advanceResetIfExpired } from './timeUtils.js';

export function buildManualUsage(
  id: string,
  name: string,
  cfg: ManualProviderConfig,
  nowMs = Date.now()
): { usage: ProviderUsage; rolledOver: boolean; nextResetAt: string } {
  const { nextResetAt, rolledOver } = advanceResetIfExpired(
    cfg.nextResetAt,
    cfg.resetCycle,
    cfg.customHours,
    nowMs
  );

  const used = rolledOver ? 0 : Math.max(0, cfg.used);
  const limit = Math.max(0.0001, cfg.limit);
  const remaining = Math.max(0, limit - used);
  const remainingPct = Math.min(100, Math.max(0, (remaining / limit) * 100));

  const cycleLabel =
    cfg.resetCycle === '5h'
      ? '5h limit'
      : cfg.resetCycle === 'daily'
        ? 'Daily limit'
        : cfg.resetCycle === 'weekly'
          ? 'Weekly limit'
          : cfg.resetCycle === 'monthly'
            ? 'Monthly limit'
            : `${cfg.customHours ?? 24}h limit`;

  return {
    rolledOver,
    nextResetAt,
    usage: {
      id,
      type: 'manual',
      name,
      source: 'manual',
      windows: [
        {
          id: `${id}-manual`,
          label: cycleLabel,
          remaining,
          limit,
          remainingPct,
          unit: cfg.unit,
          resetAt: nextResetAt,
          source: 'manual',
        },
      ],
      updatedAt: new Date(nowMs).toISOString(),
      status: 'ok',
    },
  };
}
