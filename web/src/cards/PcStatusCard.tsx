import React, { useEffect, useRef, useState } from 'react';
import { Monitor, Lock, Moon, Power } from 'lucide-react';
import { useDashboardStore } from '@/store/dashboardStore';
import { apiRequest } from '@/lib/api';
import { CardShell } from './CardShell';

export const PcStatusCard: React.FC = () => {
  const pcEnv = useDashboardStore((s) => s.topics.pc);
  const config = useDashboardStore((s) => s.topics.config.data);
  const shutdown = useDashboardStore((s) => s.shutdown);
  const setActivePage = useDashboardStore((s) => s.setActivePage);

  const pc = pcEnv.data;
  const powerEnabled = config?.powerActionsEnabled ?? true;

  const [holdPct, setHoldPct] = useState(0);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  const showTempMsg = (msg: string) => {
    setActionMsg(msg);
    window.setTimeout(() => setActionMsg(null), 2600);
  };

  const runPower = async (action: 'lock' | 'sleep' | 'shutdown' | 'cancelShutdown') => {
    if (!powerEnabled && action !== 'cancelShutdown') {
      showTempMsg('Nút nguồn đang tắt trong Settings');
      return;
    }
    try {
      await apiRequest(`/api/power/${action}`, {
        method: 'POST',
        auth: true,
      });
      if (action === 'lock') showTempMsg('Đã gửi lệnh khoá máy');
      if (action === 'sleep') showTempMsg('Đang đưa máy về chế độ ngủ');
    } catch (e) {
      showTempMsg(e instanceof Error ? e.message : 'Lỗi lệnh nguồn');
    }
  };

  const stopHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldPct(0);
  };

  const startHold = () => {
    if (!powerEnabled) {
      showTempMsg('Nút nguồn đang tắt trong Settings');
      return;
    }
    stopHold();
    holdStartRef.current = Date.now();
    holdTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - holdStartRef.current;
      const pct = Math.min(100, (elapsed / 2000) * 100);
      setHoldPct(pct);
      if (elapsed >= 2000) {
        stopHold();
        void runPower('shutdown');
      }
    }, 30);
  };

  useEffect(() => () => stopHold(), []);

  const hasHdd = pc ? pc.hddUsedPct !== null : false;

  const metrics: Array<{ label: string; temp?: number | null; pct: number | null }> = [
    { label: 'CPU', temp: pc?.cpuTempC ?? null, pct: pc?.cpuLoadPct ?? null },
    { label: 'GPU', temp: pc?.gpuTempC ?? null, pct: pc?.gpuLoadPct ?? null },
    { label: 'RAM', pct: pc?.ramUsedPct ?? null },
    { label: 'SSD', pct: pc?.ssdUsedPct ?? null },
  ];
  if (hasHdd) {
    metrics.push({ label: 'HDD', pct: pc?.hddUsedPct ?? null });
  }

  return (
    <CardShell
      status={pcEnv.status === 'loading' && !pc ? 'loading' : pcEnv.status}
      updatedAt={pcEnv.updatedAt}
      error={pcEnv.error}
      onRetry={() => void apiRequest('/api/refresh/pc', { method: 'POST', auth: true }).catch(() => {})}
      className="h-[256px] p-[14px] flex flex-col justify-between"
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setActivePage('pc')}
          className="flex items-center gap-2 hover:opacity-90 cursor-pointer"
          title="Mở chi tiết PC"
        >
          <Monitor className="w-[15px] h-[15px] text-[#dbe6e9]" strokeWidth={1.7} />
          <span className="text-[12px] font-semibold text-[#f2f6f7]">PC của bạn</span>
        </button>

        <span className="px-2.5 py-[3px] rounded-full bg-white/10 border border-white/12 text-[9.5px] font-medium text-[#e6f0f2] flex items-center gap-1.5">
          <span className="w-[5px] h-[5px] rounded-full bg-[#a8eeb8] shadow-[0_0_6px_#a8eeb8]" />
          Đang bật
        </span>
      </div>

      {/* Custom SVG PC Illustration (Monitor + Tower) */}
      <div className="flex items-center justify-center my-0.5 cursor-pointer" onClick={() => setActivePage('pc')}>
        <svg width="166" height="86" viewBox="0 0 166 86" fill="none" xmlns="http://www.w3.org/2000/svg">
          {/* Glow behind monitor */}
          <ellipse cx="66" cy="42" rx="52" ry="28" fill="url(#pcGlow)" opacity="0.5" />
          {/* Monitor stand base */}
          <rect x="44" y="75" width="44" height="4" rx="2" fill="#2c3944" stroke="rgba(255,255,255,0.16)" strokeWidth="0.6" />
          <rect x="61" y="65" width="10" height="11" fill="#232f3a" />
          {/* Monitor outer bezel */}
          <rect x="14" y="10" width="104" height="58" rx="5" fill="#17212b" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          {/* Screen */}
          <rect x="18" y="14" width="96" height="50" rx="2.5" fill="url(#screenBg)" />
          {/* Mock code/dashboard lines */}
          <rect x="24" y="21" width="18" height="2.2" rx="1.1" fill="#70b8c4" opacity="0.8" />
          <rect x="24" y="27" width="38" height="2" rx="1" fill="#89a5b5" opacity="0.6" />
          <rect x="24" y="32" width="28" height="2" rx="1" fill="#a8eeb8" opacity="0.65" />
          <rect x="24" y="37" width="44" height="2" rx="1" fill="#89a5b5" opacity="0.45" />
          <rect x="24" y="42" width="32" height="2" rx="1" fill="#b3e1ff" opacity="0.55" />
          <rect x="24" y="47" width="22" height="2" rx="1" fill="#89a5b5" opacity="0.4" />
          {/* Small side pane on monitor */}
          <rect x="76" y="21" width="31" height="35" rx="2.5" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.08)" strokeWidth="0.6" />
          <rect x="81" y="27" width="21" height="2" rx="1" fill="#b3e1ff" opacity="0.6" />
          <rect x="81" y="33" width="15" height="2" rx="1" fill="#a8eeb8" opacity="0.6" />
          <rect x="81" y="40" width="21" height="10" rx="1.5" fill="rgba(105,144,185,0.28)" />
          {/* Subtle screen bottom bar */}
          <line x1="18" y1="60" x2="114" y2="60" stroke="rgba(255,255,255,0.08)" strokeWidth="0.7" />

          {/* PC Tower */}
          <rect x="128" y="13" width="24" height="65" rx="4" fill="#18222c" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          <rect x="131" y="16" width="18" height="44" rx="2" fill="#0d151d" />
          {/* 3 Fan rings */}
          <circle cx="140" cy="25" r="5.5" stroke="#5d8ba0" strokeWidth="1" opacity="0.75" />
          <circle cx="140" cy="25" r="2" fill="#86c6d8" opacity="0.45" />
          <circle cx="140" cy="39" r="5.5" stroke="#5d8ba0" strokeWidth="1" opacity="0.75" />
          <circle cx="140" cy="39" r="2" fill="#86c6d8" opacity="0.45" />
          <circle cx="140" cy="53" r="5.5" stroke="#5d8ba0" strokeWidth="1" opacity="0.75" />
          <circle cx="140" cy="53" r="2" fill="#86c6d8" opacity="0.45" />
          {/* Power LED & front ports */}
          <circle cx="140" cy="67" r="1.6" fill="#a8eeb8" />
          <rect x="134" y="72" width="12" height="1.8" rx="0.9" fill="rgba(255,255,255,0.2)" />
          {/* Tower feet */}
          <rect x="131" y="78" width="4" height="2" rx="0.8" fill="#101820" />
          <rect x="145" y="78" width="4" height="2" rx="0.8" fill="#101820" />

          <defs>
            <radialGradient id="pcGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(66 42) rotate(90) scale(28 52)">
              <stop stopColor="#4f8fa6" />
              <stop offset="1" stopColor="#0e222b" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="screenBg" x1="18" y1="14" x2="114" y2="64" gradientUnits="userSpaceOnUse">
              <stop stopColor="#1b2d3b" />
              <stop offset="1" stopColor="#0d1721" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Metrics row */}
      <div
        className="grid gap-2.5"
        style={{ gridTemplateColumns: `repeat(${metrics.length}, minmax(0, 1fr))` }}
      >
        {metrics.map((m) => (
          <div key={m.label} className="min-w-0">
            <div className="text-[9px] text-[#a9bcc1] whitespace-nowrap truncate tabular-nums">
              {m.label}
              {m.temp !== undefined ? ` ${m.temp !== null ? `${Math.round(m.temp)}°` : '--'}` : ''}
            </div>
            <div className="mt-[2px] flex items-baseline gap-[2px] tabular-nums">
              <span className="text-[13px] font-semibold text-[#f2f6f7] leading-none">
                {m.pct !== null && Number.isFinite(m.pct) ? Math.round(m.pct) : '--'}
              </span>
              {m.pct !== null && <span className="text-[8.5px] text-[#a9bcc1]">%</span>}
            </div>
            <div className="mt-1 h-[3px] w-full rounded-full bg-white/12 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#6990b9] transition-all duration-500"
                style={{
                  width: `${m.pct !== null ? Math.min(100, Math.max(0, m.pct)) : 0}%`,
                }}
              />
            </div>
          </div>
        ))}
      </div>

      {actionMsg && (
        <div className="text-[9.5px] text-center text-[#ffe2a4] truncate -my-1">{actionMsg}</div>
      )}

      {/* Power Buttons */}
      <div className="flex items-center gap-[7px]">
        <button
          type="button"
          onClick={() => void runPower('lock')}
          className="glass-btn h-[32px] px-3 flex items-center justify-center gap-1.5 text-[10px] font-medium text-[#e3ecee] cursor-pointer shrink-0"
        >
          <Lock className="w-[12px] h-[12px] text-[#b5c7cb]" strokeWidth={1.7} />
          <span>Khóa</span>
        </button>

        <button
          type="button"
          onClick={() => void runPower('sleep')}
          className="glass-btn h-[32px] px-3 flex items-center justify-center gap-1.5 text-[10px] font-medium text-[#e3ecee] cursor-pointer shrink-0"
        >
          <Moon className="w-[12px] h-[12px] text-[#b5c7cb]" strokeWidth={1.7} />
          <span>Ngủ</span>
        </button>

        {shutdown.active ? (
          <button
            type="button"
            onClick={() => void runPower('cancelShutdown')}
            className="flex-1 h-[32px] rounded-[12px] bg-[#e89a9a]/30 border border-[#e89a9a]/55 text-[10px] font-semibold text-white cursor-pointer tabular-nums"
          >
            Huỷ tắt ({shutdown.remainingSec}s)
          </button>
        ) : (
          <button
            type="button"
            onPointerDown={startHold}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            className="relative overflow-hidden flex-1 h-[32px] rounded-[12px] bg-[#7c5358]/28 border border-[#e89a9a]/35 hover:bg-[#7c5358]/40 text-[10px] font-medium text-[#f1c4c4] flex items-center justify-center gap-1.5 cursor-pointer select-none"
          >
            <div
              className="pointer-events-none absolute inset-y-0 left-0 bg-[#e89a9a]/45 transition-all duration-75"
              style={{ width: `${holdPct}%` }}
            />
            <Power className="relative z-10 w-[12px] h-[12px]" strokeWidth={1.8} />
            <span className="relative z-10 whitespace-nowrap">
              {holdPct > 0 ? 'Giữ thêm...' : 'Giữ để tắt'}
            </span>
          </button>
        )}
      </div>
    </CardShell>
  );
};
