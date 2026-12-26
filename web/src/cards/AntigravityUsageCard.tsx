import React, { useState } from 'react';
import { useDashboardStore } from '@/store/dashboardStore';
import { apiRequest } from '@/lib/api';
import { AntigravityGroupsView } from '@/components/AntigravityGroupsView';
import { CardShell } from './CardShell';

export const AntigravityUsageCard: React.FC = () => {
  const usageEnv = useDashboardStore((s) => s.topics.usage);
  const setActivePage = useDashboardStore((s) => s.setActivePage);
  const [refreshing, setRefreshing] = useState(false);

  const agProvider =
    usageEnv.data?.providers.find((p) => p.type === 'antigravity') ?? null;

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

  return (
    <CardShell
      status={usageEnv.status === 'loading' && !agProvider ? 'loading' : 'ok'}
      className="h-[222px] p-[14px] overflow-y-auto thin-scroll flex flex-col justify-between"
    >
      <AntigravityGroupsView
        provider={agProvider}
        compact
        onRefresh={() => void refresh()}
        refreshing={refreshing}
      />
      <button
        type="button"
        onClick={() => setActivePage('usage')}
        className="mt-1 self-end text-[9.5px] text-[#b3e1ff] hover:underline cursor-pointer"
      >
        Mở trang Usage →
      </button>
    </CardShell>
  );
};
