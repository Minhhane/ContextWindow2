import React from 'react';
import {
  Home,
  Monitor,
  Gauge,
  CalendarDays,
  Sofa,
  Sparkles,
  Network,
  Zap,
  Tablet,
  Moon,
  Sun,
} from 'lucide-react';
import { useDashboardStore, type PageId } from '@/store/dashboardStore';

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'pc', label: 'PC', icon: Monitor },
  { id: 'usage', label: 'Usage', icon: Gauge },
  { id: 'calendar', label: 'Lịch', icon: CalendarDays },
  { id: 'rooms', label: 'Phòng', icon: Sofa },
  { id: 'scenes', label: 'Cảnh', icon: Sparkles },
  { id: 'network', label: 'Mạng', icon: Network },
  { id: 'buttons', label: 'Nút bấm', icon: Zap },
  { id: 'tablet', label: 'Tablet', icon: Tablet },
];

export const Sidebar: React.FC<{ mobile?: boolean }> = ({ mobile = false }) => {
  const activePage = useDashboardStore((s) => s.activePage);
  const setActivePage = useDashboardStore((s) => s.setActivePage);
  const dimMode = useDashboardStore((s) => s.prefs.dimMode);
  const updatePrefs = useDashboardStore((s) => s.updatePrefs);

  if (mobile) {
    return (
      <nav className="flex items-center gap-1.5 overflow-x-auto pb-2 thin-scroll">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activePage === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActivePage(id)}
              className={`shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-medium transition-all cursor-pointer ${
                active
                  ? 'bg-[#b3e1ff]/22 border border-[#b3e1ff]/35 text-[#f2f6f7]'
                  : 'glass-btn text-[#a9bcc1]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span>{label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => updatePrefs({ dimMode: !dimMode })}
          title={dimMode ? 'Tắt chế độ đêm dịu' : 'Bật chế độ đêm dịu'}
          className="shrink-0 glass-btn p-2 text-[#a9bcc1] hover:text-[#f2f6f7] cursor-pointer"
        >
          {dimMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
      </nav>
    );
  }

  return (
    <div className="flex flex-col items-center h-full justify-between select-none">
      <nav
        className="w-[66px] rounded-[28px] py-2.5 px-1.5 flex flex-col items-center gap-0.5 border border-white/15"
        style={{
          background:
            'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.05) 100%)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18), 0 14px 30px rgba(0,0,0,0.3)',
        }}
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activePage === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActivePage(id)}
              title={label}
              className={`w-[54px] h-[49px] rounded-[16px] flex flex-col items-center justify-center gap-[3px] transition-all cursor-pointer ${
                active
                  ? 'bg-[#6e959c]/55 border border-white/25 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_4px_12px_rgba(0,0,0,0.2)]'
                  : 'border border-transparent text-[#b8cbd0] hover:bg-white/8 hover:text-white'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2 : 1.65} />
              <span className={`text-[9px] leading-none tracking-[0.01em] ${active ? 'font-semibold' : 'font-medium'}`}>
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={() => updatePrefs({ dimMode: !dimMode })}
        title={dimMode ? 'Tắt chế độ đêm dịu' : 'Bật chế độ đêm dịu'}
        className={`w-[36px] h-[36px] rounded-full flex items-center justify-center transition-all cursor-pointer ${
          dimMode
            ? 'bg-[#ffe2a4]/20 border border-[#ffe2a4]/40 text-[#ffe2a4]'
            : 'text-[#a9bcc1] hover:text-white hover:bg-white/10'
        }`}
      >
        {dimMode ? <Sun className="w-[16px] h-[16px]" strokeWidth={1.7} /> : <Moon className="w-[16px] h-[16px]" strokeWidth={1.7} />}
      </button>
    </div>
  );
};
