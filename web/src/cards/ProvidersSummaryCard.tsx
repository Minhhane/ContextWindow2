import React from 'react';
import { Plus } from 'lucide-react';
import { useDashboardStore } from '@/store/dashboardStore';
import { UsageRing } from '@/components/AntigravityGroupsView';
import { CardShell } from './CardShell';

export const ProvidersSummaryCard: React.FC = () => {
  const usage = useDashboardStore((s) => s.topics.usage.data);
  const setActivePage = useDashboardStore((s) => s.setActivePage);

  const others = (usage?.providers ?? []).filter((p) => p.type !== 'antigravity');

  return (
    <CardShell className="h-[222px] p-[14px] flex flex-col justify-between">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[12px] font-semibold text-[#f2f6f7]">AI Providers</span>
        <button
          type="button"
          onClick={() => setActivePage('usage')}
          className="glass-btn px-2 py-1 text-[9.5px] text-[#dbe6e9] flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3 h-3" /> Thêm model
        </button>
      </div>

      {usage?.recommendation && (
        <div className="text-[10px] text-[#a8eeb8] bg-[#a8eeb8]/10 border border-[#a8eeb8]/20 rounded-lg px-2 py-1 mb-2 truncate">
          {usage.recommendation}
        </div>
      )}

      <div className="flex-1 overflow-y-auto thin-scroll flex flex-col gap-2">
        {others.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center text-[10.5px] text-[#a9bcc1] gap-1">
            <span>Chưa thêm provider ngoài</span>
            <button
              type="button"
              onClick={() => setActivePage('usage')}
              className="text-[#b3e1ff] hover:underline cursor-pointer text-[10px]"
            >
              Thêm OpenRouter, DeepSeek, OpenAI, Manual...
            </button>
          </div>
        ) : (
          others.map((p) => {
            const first = p.windows[0];
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePage('usage')}
                className="flex items-center justify-between p-2 rounded-xl bg-white/5 border border-white/8 hover:bg-white/10 transition-colors cursor-pointer text-left"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#f2f6f7] truncate">{p.name}</div>
                  <div className="text-[9px] text-[#a9bcc1] uppercase">
                    {p.source === 'live'
                      ? 'Live'
                      : p.source === 'estimated'
                        ? 'Ước tính'
                        : 'Nhập tay'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] tabular-nums text-[#e3ecee]">
                    {first && first.remainingPct !== null
                      ? `${Math.round(first.remainingPct)}%`
                      : first?.remaining !== undefined
                        ? `${first.unit === 'cny' ? '¥' : '$'}${first.remaining.toFixed(2)}`
                        : '--'}
                  </span>
                  <UsageRing remainingPct={first?.remainingPct ?? null} size={17} strokeWidth={2.2} />
                </div>
              </button>
            );
          })
        )}
      </div>
    </CardShell>
  );
};
