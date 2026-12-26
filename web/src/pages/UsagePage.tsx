import React, { useState } from 'react';
import { Plus, RefreshCw, ArrowDownWideNarrow, Pencil, Trash2 } from 'lucide-react';
import type { ProviderConfigPublic } from '@shared/types';
import { useDashboardStore } from '@/store/dashboardStore';
import { apiRequest } from '@/lib/api';
import { formatResetCountdown } from '@/lib/format';
import { AntigravityGroupsView, UsageRing } from '@/components/AntigravityGroupsView';
import { AddProviderModal } from '@/components/AddProviderModal';

export const UsagePage: React.FC = () => {
  const usage = useDashboardStore((s) => s.topics.usage.data);
  const config = useDashboardStore((s) => s.topics.config.data);
  const sortLowestFirst = useDashboardStore((s) => s.prefs.sortUsageLowestFirst);
  const updatePrefs = useDashboardStore((s) => s.updatePrefs);

  const [refreshing, setRefreshing] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProviderConfigPublic | null>(null);

  const agProvider = usage?.providers.find((p) => p.type === 'antigravity') ?? null;
  const externalProviders = usage?.providers.filter((p) => p.type !== 'antigravity') ?? [];

  const sortedExternals = sortLowestFirst
    ? [...externalProviders].sort((a, b) => {
        const av = a.windows[0]?.remainingPct ?? 999;
        const bv = b.windows[0]?.remainingPct ?? 999;
        return av - bv;
      })
    : externalProviders;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await apiRequest('/api/refresh/usage', { method: 'POST', auth: true });
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  };

  const deleteProvider = async (id: string) => {
    try {
      await apiRequest(`/api/providers/${id}`, { method: 'DELETE', auth: true });
    } catch {
      // ignore
    }
  };

  return (
    <div className="h-full w-full flex flex-col gap-3 overflow-y-auto thin-scroll pr-1">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-[16px] font-semibold text-white">AI Usage Monitor</h2>
          {usage?.recommendation ? (
            <div className="text-[11px] text-[#a8eeb8] mt-0.5">{usage.recommendation}</div>
          ) : (
            <div className="text-[10.5px] text-[#a9bcc1] mt-0.5">
              Theo dõi quota Antigravity (60s) và API provider (5 phút)
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => updatePrefs({ sortUsageLowestFirst: !sortLowestFirst })}
            className={`glass-btn px-2.5 h-[32px] text-[10.5px] flex items-center gap-1.5 cursor-pointer ${
              sortLowestFirst ? 'border-[#ffe2a4]/50 text-[#ffe2a4] bg-[#ffe2a4]/12' : 'text-[#dce8eb]'
            }`}
          >
            <ArrowDownWideNarrow className="w-3.5 h-3.5" />
            Sắp hết lên đầu
          </button>

          <button
            type="button"
            onClick={() => void refresh()}
            className="glass-btn px-2.5 h-[32px] text-[10.5px] text-[#dce8eb] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Làm mới
          </button>

          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="h-[32px] px-3 rounded-xl bg-[#a8eeb8]/24 hover:bg-[#a8eeb8]/34 border border-[#a8eeb8]/40 text-[11px] font-semibold text-[#e6ffec] flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm model
          </button>
        </div>
      </div>

      {/* Main Grid: Antigravity (exact usage.png design) + External Providers */}
      <div className="grid grid-cols-1 md:grid-cols-[0.95fr_1.05fr] gap-3 flex-1 min-h-0">
        <div className="glass-card p-5 overflow-y-auto thin-scroll">
          <AntigravityGroupsView
            provider={agProvider}
            sortLowestFirst={sortLowestFirst}
            onRefresh={() => void refresh()}
            refreshing={refreshing}
          />
        </div>

        <div className="glass-card p-4 overflow-y-auto thin-scroll flex flex-col gap-2.5">
          <div className="text-[12.5px] font-semibold text-white">Model / Provider khác</div>

          {sortedExternals.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 gap-2">
              <div className="text-[11.5px] text-[#a9bcc1]">
                Chưa thêm provider nào.
              </div>
              <div className="text-[10px] text-[#a9bcc1]/75 max-w-[260px]">
                Hỗ trợ OpenRouter, DeepSeek, OpenAI (Admin), Anthropic (Admin), Custom API và Manual (nhập tay).
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setModalOpen(true);
                }}
                className="glass-btn px-3 py-1.5 text-[11px] text-[#b3e1ff] mt-1 cursor-pointer"
              >
                + Thêm model đầu tiên
              </button>
            </div>
          ) : (
            sortedExternals.map((p) => {
              const cfg = config?.providers.find((c) => c.id === p.id) ?? null;
              return (
                <div
                  key={p.id}
                  className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[12.5px] font-semibold text-white truncate">
                        {p.name}
                      </span>
                      <span
                        className={`px-1.5 py-[1px] rounded-full text-[8.5px] font-semibold uppercase ${
                          p.source === 'live'
                            ? 'bg-[#a8eeb8]/18 text-[#a8eeb8] border border-[#a8eeb8]/30'
                            : p.source === 'estimated'
                              ? 'bg-[#ffe2a4]/18 text-[#ffe2a4] border border-[#ffe2a4]/30'
                              : 'bg-[#b3e1ff]/18 text-[#b3e1ff] border border-[#b3e1ff]/30'
                        }`}
                      >
                        {p.source === 'live'
                          ? 'Live'
                          : p.source === 'estimated'
                            ? 'Ước tính'
                            : 'Nhập tay'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {cfg && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(cfg);
                            setModalOpen(true);
                          }}
                          className="p-1 rounded-md text-[#a9bcc1] hover:text-white hover:bg-white/10 cursor-pointer"
                          title="Chỉnh sửa"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void deleteProvider(p.id)}
                        className="p-1 rounded-md text-[#a9bcc1] hover:text-[#e89a9a] hover:bg-white/10 cursor-pointer"
                        title="Xoá"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {p.error && (
                    <div className="text-[10px] text-[#e89a9a] bg-[#e89a9a]/10 border border-[#e89a9a]/25 rounded-lg px-2 py-1">
                      {p.error}
                    </div>
                  )}

                  {p.windows.map((w) => {
                    const countdown = formatResetCountdown(w.resetAt);
                    const amountText =
                      w.remaining !== undefined
                        ? w.unit === 'usd'
                          ? `$${w.remaining.toFixed(2)}${w.limit ? ` / $${w.limit.toFixed(2)}` : ''}`
                          : w.unit === 'cny'
                            ? `¥${w.remaining.toFixed(2)}${w.limit ? ` / ¥${w.limit.toFixed(2)}` : ''}`
                            : `${w.remaining}${w.limit ? ` / ${w.limit}` : ''} ${w.unit ?? ''}`
                        : null;

                    return (
                      <div key={w.id} className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11.5px] text-[#c5d6da]">{w.label}</div>
                          {amountText && (
                            <div className="text-[10.5px] text-white tabular-nums">{amountText}</div>
                          )}
                          {countdown && (
                            <div className="text-[10px] text-[#9eb2b7] tabular-nums">{countdown}</div>
                          )}
                          {w.estimatedExhaustAt && (
                            <div className="text-[9.5px] text-[#ffe2a4] tabular-nums">
                              Ước tính hết lúc{' '}
                              {new Date(w.estimatedExhaustAt).toLocaleTimeString('vi-VN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[12px] font-medium text-[#f2f6f7] tabular-nums">
                            {w.remainingPct !== null ? `${Math.round(w.remainingPct)}% left` : '--'}
                          </span>
                          <UsageRing remainingPct={w.remainingPct} size={20} strokeWidth={2.4} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
      </div>

      {modalOpen && (
        <AddProviderModal
          editing={editing}
          onClose={() => setModalOpen(false)}
          onSaved={() => void refresh()}
        />
      )}
    </div>
  );
};
