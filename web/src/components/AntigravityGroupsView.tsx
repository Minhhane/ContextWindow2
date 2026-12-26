import React, { useEffect, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import type { ProviderUsage, UsageGroup, UsageWindow } from '@shared/types';
import { formatResetCountdown, usageColor } from '@/lib/format';

export const UsageRing: React.FC<{
  remainingPct: number | null;
  size?: number;
  strokeWidth?: number;
  trackColor?: string;
}> = ({
  remainingPct,
  size = 20,
  strokeWidth = 2.4,
  trackColor = 'rgba(255,255,255,0.16)',
}) => {
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const clamped =
    remainingPct === null || !Number.isFinite(remainingPct)
      ? 0
      : Math.min(100, Math.max(0, remainingPct));
  const offset = c * (1 - clamped / 100);
  const stroke = usageColor(remainingPct);

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0 -rotate-90">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={trackColor}
        strokeWidth={strokeWidth}
      />
      {remainingPct !== null && Number.isFinite(remainingPct) && clamped > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      )}
    </svg>
  );
};

export const AntigravityGroupsView: React.FC<{
  provider: ProviderUsage | null;
  compact?: boolean;
  sortLowestFirst?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  theme?: 'dark' | 'light';
}> = ({
  provider,
  compact = false,
  sortLowestFirst = false,
  onRefresh,
  refreshing = false,
  theme = 'dark',
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const isLight = theme === 'light';

  const groups: UsageGroup[] = (() => {
    if (!provider) return [];
    if (provider.groups && provider.groups.length > 0) return provider.groups;
    if (provider.windows.length > 0) {
      return [
        {
          id: provider.id,
          displayName: provider.name,
          windows: provider.windows,
        },
      ];
    }
    return [];
  })();

  const sortWindows = (wins: UsageWindow[]) => {
    if (!sortLowestFirst) return wins;
    return [...wins].sort((a, b) => {
      const av = a.remainingPct ?? 999;
      const bv = b.remainingPct ?? 999;
      return av - bv;
    });
  };

  return (
    <div className="flex flex-col">
      {/* Header matching Antigravity popup */}
      <div className={`flex items-center justify-between ${compact ? 'mb-2' : 'mb-3'}`}>
        <div className="flex items-center gap-2">
          <span
            className={`${compact ? 'text-[12px]' : 'text-[13.5px]'} font-medium ${
              isLight ? 'text-[#5c6266]' : 'text-[#a9bcc1]'
            }`}
          >
            Usage
          </span>
          {provider && (
            <span
              className={`px-1.5 py-[1px] rounded-full text-[8.5px] font-semibold uppercase tracking-wide ${
                provider.status === 'stale'
                  ? 'bg-[#ffe2a4]/18 text-[#ffe2a4] border border-[#ffe2a4]/30'
                  : provider.source === 'live'
                    ? 'bg-[#a8eeb8]/18 text-[#a8eeb8] border border-[#a8eeb8]/30'
                    : provider.source === 'estimated'
                      ? 'bg-[#ffe2a4]/18 text-[#ffe2a4] border border-[#ffe2a4]/30'
                      : 'bg-[#b3e1ff]/18 text-[#b3e1ff] border border-[#b3e1ff]/30'
              }`}
            >
              {provider.status === 'stale'
                ? 'Cũ'
                : provider.source === 'live'
                  ? 'Live'
                  : provider.source === 'estimated'
                    ? 'Ước tính'
                    : 'Nhập tay'}
            </span>
          )}
        </div>

        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            title="Làm mới Antigravity Usage"
            className={`p-1 rounded-md transition-colors cursor-pointer ${
              isLight
                ? 'text-[#666] hover:bg-black/5'
                : 'text-[#a9bcc1] hover:text-white hover:bg-white/10'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {/* Body */}
      {!provider || groups.length === 0 ? (
        <div
          className={`rounded-xl border p-3.5 text-center ${
            isLight
              ? 'bg-black/3 border-black/8 text-[#5c6266]'
              : 'bg-white/4 border-white/10 text-[#a9bcc1]'
          }`}
        >
          <Sparkles className="w-4 h-4 mx-auto mb-1 opacity-70" />
          <div className="text-[11px] font-medium">
            {provider?.staleReason || provider?.error || 'Mở Antigravity để cập nhật'}
          </div>
          {!provider && (
            <div className="text-[9.5px] mt-0.5 opacity-75">
              Chưa phát hiện language server trên localhost
            </div>
          )}
        </div>
      ) : (
        <div className={compact ? 'flex flex-col gap-2.5' : 'flex flex-col gap-3.5'}>
          {groups.map((grp) => (
            <div key={grp.id} className="flex flex-col">
              <div
                className={`${compact ? 'text-[12px] mb-1.5' : 'text-[13.5px] mb-2'} font-semibold tracking-[-0.01em] ${
                  isLight ? 'text-[#1c1f21]' : 'text-[#f2f6f7]'
                }`}
              >
                {grp.displayName}
              </div>

              <div className={compact ? 'flex flex-col gap-2' : 'flex flex-col gap-2.5'}>
                {sortWindows(grp.windows).map((win) => {
                  const countdown = formatResetCountdown(win.resetAt, nowMs);
                  const pctText =
                    win.remainingPct !== null && Number.isFinite(win.remainingPct)
                      ? `${Math.round(win.remainingPct)}% left`
                      : '--';

                  return (
                    <div key={win.id} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div
                          className={`${compact ? 'text-[11.5px]' : 'text-[13px]'} leading-snug ${
                            isLight ? 'text-[#4e5459]' : 'text-[#b7c8cd]'
                          }`}
                        >
                          {win.label}
                        </div>
                        {countdown && (
                          <div
                            className={`${compact ? 'text-[10.5px]' : 'text-[12px]'} leading-snug tabular-nums ${
                              isLight ? 'text-[#5b6166]' : 'text-[#9eb2b7]'
                            }`}
                          >
                            {countdown}
                          </div>
                        )}
                        {!compact && win.estimatedExhaustAt && (
                          <div className="text-[10px] text-[#ffe2a4]/90 mt-0.5 tabular-nums">
                            Ước tính sẽ hết lúc{' '}
                            {new Date(win.estimatedExhaustAt).toLocaleTimeString('vi-VN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 pt-[1px]">
                        <span
                          className={`${compact ? 'text-[11.5px]' : 'text-[13px]'} tabular-nums font-medium ${
                            isLight ? 'text-[#4a5055]' : 'text-[#e3ecee]'
                          }`}
                        >
                          {pctText}
                        </span>
                        <UsageRing
                          remainingPct={win.remainingPct}
                          size={compact ? 17 : 20}
                          strokeWidth={compact ? 2.2 : 2.5}
                          trackColor={
                            isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.15)'
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {provider?.status === 'stale' && provider.staleReason && groups.length > 0 && (
        <div className="mt-2.5 text-[10px] text-[#ffe2a4] bg-[#ffe2a4]/10 border border-[#ffe2a4]/25 rounded-lg px-2.5 py-1.5">
          {provider.staleReason}
        </div>
      )}
    </div>
  );
};
