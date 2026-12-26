import React from 'react';
import { Power, Wind, Thermometer, Droplets, Layers } from 'lucide-react';
import type { PurifierMode } from '@shared/types';
import { useDashboardStore } from '@/store/dashboardStore';
import { apiRequest } from '@/lib/api';
import { CardShell } from './CardShell';

const MODES: Array<{ id: PurifierMode; label: string }> = [
  { id: 'auto', label: 'Tự động' },
  { id: 'sleep', label: 'Ngủ' },
  { id: 'manual', label: 'Thủ công' },
  { id: 'level', label: 'Theo mức' },
];

export const AirPurifierCard: React.FC = () => {
  const devices = useDashboardStore((s) => s.topics.devices.data);

  const purifier = devices?.airPurifier ?? {
    on: true,
    pm25: 29,
    tempC: 29.2,
    humidityPct: 41,
    filterPct: 99,
    mode: 'auto' as PurifierMode,
  };

  const patchPurifier = async (patch: Partial<typeof purifier>) => {
    try {
      await apiRequest('/api/devices/state', {
        method: 'POST',
        auth: true,
        body: JSON.stringify({ airPurifier: { ...purifier, ...patch } }),
      });
    } catch {
      // handled gracefully
    }
  };

  const modeLabel = MODES.find((m) => m.id === purifier.mode)?.label ?? 'Tự động';
  const qualityLabel = purifier.pm25 <= 35 ? 'Tốt' : purifier.pm25 <= 75 ? 'Trung bình' : 'Kém';

  // Gauge arc geometry (starts ~150deg, sweeps ~240deg)
  const size = 94;
  const cx = size / 2;
  const cy = size / 2;
  const r = 38;
  const startAngle = 140;
  const sweepAngle = 260;
  const frac = purifier.on ? Math.min(1, Math.max(0.18, purifier.pm25 / 120)) : 0;
  const activeSweep = sweepAngle * (purifier.on ? Math.max(0.55, frac) : 0);

  const polar = (angleDeg: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const arcPath = (a0: number, sweep: number) => {
    if (sweep <= 0) return '';
    const p1 = polar(a0);
    const p2 = polar(a0 + sweep);
    const largeArc = sweep > 180 ? 1 : 0;
    return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  };

  return (
    <CardShell isDemo className="h-[222px] p-[14px] flex flex-col justify-between">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-white/6 border border-white/10 flex items-center justify-center text-[#a8eeb8]">
            <Wind className="w-4 h-4" strokeWidth={1.8} />
          </div>
          <div>
            <div className="text-[12px] font-semibold text-[#f2f6f7] leading-tight">
              Máy lọc không khí
            </div>
            <div className="text-[10px] text-[#a9bcc1] mt-0.5">
              {purifier.on ? modeLabel : 'Đã tắt'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => patchPurifier({ on: !purifier.on })}
          aria-label="Bật/Tắt máy lọc không khí"
          className={`w-[36px] h-[36px] rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 ${
            purifier.on
              ? 'bg-[#b7f2c4] text-[#113120] shadow-[0_0_16px_rgba(168,238,184,0.35)]'
              : 'bg-white/10 text-[#a9bcc1] border border-white/15 hover:bg-white/15'
          }`}
        >
          <Power className="w-[15px] h-[15px]" strokeWidth={2.2} />
        </button>
      </div>

      {/* Middle Gauge & Readouts */}
      <div className="flex items-center gap-3 my-0.5">
        <div className="relative w-[94px] h-[94px] shrink-0">
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <path
              d={arcPath(startAngle, sweepAngle)}
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            {purifier.on && (
              <path
                d={arcPath(startAngle, activeSweep)}
                fill="none"
                stroke="#85d79b"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
            <span className="text-[28px] font-light leading-none text-[#f2f6f7] tabular-nums">
              {purifier.on ? purifier.pm25 : '--'}
            </span>
            <span className="text-[9px] text-[#a9bcc1] mt-1">µg/m³</span>
          </div>
        </div>

        <div className="flex-1 min-w-0">
          <div className="text-[14px] font-semibold text-[#f2f6f7] leading-tight">
            {purifier.on ? qualityLabel : 'Tạm nghỉ'}
          </div>
          <div className="text-[10px] text-[#a9bcc1] mt-0.5 truncate">
            Bụi mịn PM2.5, theo máy
          </div>

          <div className="flex items-center gap-2.5 mt-2.5 text-[10px] text-[#dbe6e9] tabular-nums">
            <span className="flex items-center gap-0.5">
              <Thermometer className="w-3 h-3 text-[#a9bcc1]" strokeWidth={1.7} />
              {purifier.tempC.toFixed(1).replace('.', ',')}°
            </span>
            <span className="flex items-center gap-0.5">
              <Droplets className="w-3 h-3 text-[#a9bcc1]" strokeWidth={1.7} />
              {purifier.humidityPct}%
            </span>
            <span className="flex items-center gap-0.5">
              <Layers className="w-3 h-3 text-[#a9bcc1]" strokeWidth={1.7} />
              Lõi {purifier.filterPct}%
            </span>
          </div>
        </div>
      </div>

      {/* Mode Selector */}
      <div className="h-[36px] rounded-[12px] bg-black/22 border border-white/8 p-[3px] grid grid-cols-4 gap-1">
        {MODES.map((m) => {
          const active = purifier.on && purifier.mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => patchPurifier({ mode: m.id, on: true })}
              className={`rounded-[9px] text-[9.5px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-white/22 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                  : 'text-[#b5c7cb] hover:text-white hover:bg-white/8'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>
    </CardShell>
  );
};
