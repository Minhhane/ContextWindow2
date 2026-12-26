import React, { useEffect, useState } from 'react';
import { WifiOff, SlidersHorizontal, ShieldAlert, Settings } from 'lucide-react';
import { useDashboardStore } from '@/store/dashboardStore';
import { apiRequest } from '@/lib/api';
import { Sidebar } from './Sidebar';

const BASE_W = 1046;
const BASE_H = 640;

export const Frame: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const wsStatus = useDashboardStore((s) => s.wsStatus);
  const dimMode = useDashboardStore((s) => s.prefs.dimMode);
  const scaleMode = useDashboardStore((s) => s.prefs.scaleMode);
  const shutdown = useDashboardStore((s) => s.shutdown);
  const setCustomizeOpen = useDashboardStore((s) => s.setCustomizeOpen);
  const activePage = useDashboardStore((s) => s.activePage);
  const setActivePage = useDashboardStore((s) => s.setActivePage);

  const [vw, setVw] = useState(() => window.innerWidth);
  const [vh, setVh] = useState(() => window.innerHeight);

  useEffect(() => {
    const onResize = () => {
      setVw(window.innerWidth);
      setVh(window.innerHeight);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isMobile = vw < 900;

  const scale = (() => {
    if (isMobile) return 1;
    const padX = scaleMode === 'fill' ? 0 : 28;
    const padY = scaleMode === 'fill' ? 0 : 28;
    const sx = (vw - padX) / BASE_W;
    const sy = (vh - padY) / BASE_H;
    return Math.max(0.5, Math.min(sx, sy));
  })();

  const cancelShutdown = async () => {
    try {
      await apiRequest('/api/power/cancelShutdown', { method: 'POST', auth: true });
    } catch {
      // ignore
    }
  };

  const banner = (
    <>
      {wsStatus === 'disconnected' && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#3a2024]/95 border border-[#e89a9a]/45 text-[11px] font-medium text-[#ffd0d0] shadow-xl">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Mất kết nối — đang tự động kết nối lại...</span>
        </div>
      )}

      {shutdown.active && (
        <div className="fixed top-12 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-3 px-4 py-2 rounded-full bg-[#5a2228]/95 border border-[#e89a9a]/65 text-[12px] font-semibold text-white shadow-2xl">
          <ShieldAlert className="w-4 h-4 text-[#ffe2a4]" />
          <span className="tabular-nums">
            PC sẽ tắt sau {shutdown.remainingSec} giây
          </span>
          <button
            type="button"
            onClick={() => void cancelShutdown()}
            className="px-3 py-1 rounded-full bg-white text-[#2c1215] text-[11px] font-bold hover:bg-[#f2f6f7] cursor-pointer"
          >
            Huỷ tắt máy
          </button>
        </div>
      )}
    </>
  );

  if (isMobile) {
    return (
      <div className="min-h-screen w-full dashboard-screen overflow-y-auto px-3 py-3 text-[#f2f6f7]">
        {banner}
        {dimMode && (
          <div className="pointer-events-none fixed inset-0 z-40 bg-black/35" />
        )}
        <div className="max-w-[600px] mx-auto flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0">
              <Sidebar mobile />
            </div>
            <button
              type="button"
              onClick={() => setActivePage('settings')}
              className={`glass-btn p-2 shrink-0 cursor-pointer ${
                activePage === 'settings'
                  ? 'bg-[#b3e1ff]/22 border-[#b3e1ff]/40 text-white'
                  : 'text-[#a9bcc1] hover:text-white'
              }`}
              title="Cài đặt (Settings)"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCustomizeOpen(true)}
              className="glass-btn p-2 text-[#a9bcc1] hover:text-white shrink-0 cursor-pointer"
              title="Tùy chỉnh"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="w-screen h-screen bg-[#070a0f] flex items-center justify-center overflow-hidden relative">
      {banner}

      <div
        className="relative tablet-bezel rounded-[30px] p-[10px]"
        style={{
          width: BASE_W,
          height: BASE_H,
          transform: `scale(${scale})`,
          transformOrigin: 'center center',
          flexShrink: 0,
        }}
      >
        {/* Inner Tablet Screen */}
        <div className="relative w-full h-full rounded-[22px] overflow-hidden dashboard-screen">
          {dimMode && (
            <div className="pointer-events-none absolute inset-0 z-30 bg-black/35 transition-opacity" />
          )}

          {/* Subtle bottom-right Settings + Customize buttons */}
          <button
            type="button"
            onClick={() => setActivePage('settings')}
            title="Cài đặt (Settings)"
            className={`absolute bottom-[10px] right-[44px] z-20 w-[26px] h-[26px] rounded-full border flex items-center justify-center transition-all cursor-pointer ${
              activePage === 'settings'
                ? 'bg-[#b3e1ff]/25 border-[#b3e1ff]/45 text-white'
                : 'bg-white/8 hover:bg-white/16 border-white/12 text-[#a9bcc1] hover:text-white'
            }`}
          >
            <Settings className="w-[12px] h-[12px]" strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            title="Tùy chỉnh bố cục & đổi thẻ AI Usage"
            className="absolute bottom-[10px] right-[12px] z-20 w-[26px] h-[26px] rounded-full bg-white/8 hover:bg-white/16 border border-white/12 flex items-center justify-center text-[#a9bcc1] hover:text-white transition-all cursor-pointer"
          >
            <SlidersHorizontal className="w-[12px] h-[12px]" strokeWidth={1.8} />
          </button>

          {children}
        </div>
      </div>
    </div>
  );
};
