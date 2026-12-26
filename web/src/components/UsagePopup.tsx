import React, { useState } from 'react';
import { X, ArrowUpRight } from 'lucide-react';
import { useDashboardStore } from '@/store/dashboardStore';
import { apiRequest } from '@/lib/api';
import { AntigravityGroupsView } from './AntigravityGroupsView';

export const UsagePopup: React.FC = () => {
  const open = useDashboardStore((s) => s.usagePopupOpen);
  const setOpen = useDashboardStore((s) => s.setUsagePopupOpen);
  const setActivePage = useDashboardStore((s) => s.setActivePage);
  const usage = useDashboardStore((s) => s.topics.usage.data);
  const [refreshing, setRefreshing] = useState(false);

  if (!open) return null;

  const agProvider = usage?.providers.find((p) => p.type === 'antigravity') ?? null;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await apiRequest('/api/refresh/usage', { method: 'POST', auth: true });
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-[336px] max-w-full rounded-[20px] border border-white/15 p-5 shadow-[0_24px_70px_rgba(0,0,0,0.65)]"
        style={{
          background:
            'linear-gradient(160deg, rgba(20, 39, 49, 0.96) 0%, rgba(12, 24, 32, 0.97) 100%)',
          backdropFilter: 'blur(24px)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-end -mt-2 -mr-2 mb-1">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-[#a9bcc1] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <AntigravityGroupsView
          provider={agProvider}
          onRefresh={() => void handleRefresh()}
          refreshing={refreshing}
        />

        {usage?.recommendation && (
          <div className="mt-3.5 text-[10.5px] text-[#a8eeb8] bg-[#a8eeb8]/10 border border-[#a8eeb8]/22 rounded-xl px-3 py-2">
            {usage.recommendation}
          </div>
        )}

        <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between">
          <span className="text-[10px] text-[#a9bcc1]">
            Tự động cập nhật mỗi 60 giây
          </span>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setActivePage('usage');
            }}
            className="glass-btn px-3 py-1.5 text-[10.5px] font-medium text-[#f2f6f7] flex items-center gap-1 cursor-pointer"
          >
            Chi tiết <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
