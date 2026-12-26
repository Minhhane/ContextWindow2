import React from 'react';
import { Power, Fan, MoveHorizontal, Lightbulb } from 'lucide-react';
import type { FanMode } from '@shared/types';
import { useDashboardStore } from '@/store/dashboardStore';
import { apiRequest } from '@/lib/api';
import { CardShell } from './CardShell';

const FAN_MODES: Array<{ id: FanMode; label: string }> = [
  { id: 'natural', label: 'Tự nhiên' },
  { id: 'sleep', label: 'Ngủ' },
  { id: 'normal', label: 'Thường' },
];

export const FanLumiasCard: React.FC = () => {
  const devices = useDashboardStore((s) => s.topics.devices.data);

  const fan = devices?.fan ?? {
    on: true,
    speed: 3,
    mode: 'natural' as FanMode,
    oscillate: false,
    led: true,
  };

  const patchFan = async (patch: Partial<typeof fan>) => {
    try {
      await apiRequest('/api/devices/state', {
        method: 'POST',
        auth: true,
        body: JSON.stringify({ fan: { ...fan, ...patch } }),
      });
    } catch {
      // handled gracefully
    }
  };

  const modeLabel = FAN_MODES.find((m) => m.id === fan.mode)?.label ?? 'Tự nhiên';

  return (
    <CardShell isDemo className="h-[222px] p-[14px] flex flex-col justify-between">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-white/6 border border-white/10 flex items-center justify-center text-[#b3e1ff]">
            <Fan
              className={`w-4 h-4 ${fan.on ? 'animate-spin' : ''}`}
              style={{ animationDuration: fan.on ? `${Math.max(0.6, 2.8 - fan.speed * 0.25)}s` : undefined }}
              strokeWidth={1.8}
            />
          </div>
          <div>
            <div className="text-[12px] font-semibold text-[#f2f6f7] leading-tight">
              Quạt Lumias F09
            </div>
            <div className="text-[10px] text-[#a9bcc1] mt-0.5">
              {fan.on ? modeLabel : 'Đã tắt'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => patchFan({ on: !fan.on })}
          aria-label="Bật/Tắt quạt Lumias F09"
          className={`w-[36px] h-[36px] rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 ${
            fan.on
              ? 'bg-[#b3e1ff] text-[#112c3e] shadow-[0_0_16px_rgba(179,225,255,0.35)]'
              : 'bg-white/10 text-[#a9bcc1] border border-white/15 hover:bg-white/15'
          }`}
        >
          <Power className="w-[15px] h-[15px]" strokeWidth={2.2} />
        </button>
      </div>

      {/* Speed Meter */}
      <div className="mt-1">
        <div className="flex items-center justify-between text-[10px] mb-2">
          <span className="text-[#a9bcc1]">Tốc độ</span>
          <span className="tabular-nums font-semibold text-[#f2f6f7]">
            {fan.on ? fan.speed : 0} <span className="text-[#a9bcc1] font-normal">/ 8</span>
          </span>
        </div>

        <div className="grid grid-cols-8 gap-[5px] items-end h-[58px]">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((lvl) => {
            const active = fan.on && lvl <= fan.speed;
            const barHeight = 14 + lvl * 4.5;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => patchFan({ speed: lvl, on: true })}
                className="group flex flex-col items-center justify-end gap-1.5 h-full cursor-pointer"
                title={`Tốc độ ${lvl}`}
              >
                <div
                  className={`w-full rounded-[6px] transition-all duration-150 ${
                    active
                      ? 'bg-gradient-to-b from-[#9dc4ea] to-[#7498c0] shadow-[0_0_10px_rgba(149,184,226,0.28)]'
                      : 'bg-white/12 group-hover:bg-white/22'
                  }`}
                  style={{ height: `${barHeight}px` }}
                />
                <span
                  className={`text-[9px] leading-none tabular-nums ${
                    active ? 'text-[#f2f6f7] font-semibold' : 'text-[#a9bcc1]/70'
                  }`}
                >
                  {lvl}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Modes & Actions */}
      <div className="flex items-center gap-2">
        <div className="flex-1 h-[36px] rounded-[12px] bg-black/22 border border-white/8 p-[3px] grid grid-cols-3 gap-1">
          {FAN_MODES.map((m) => {
            const active = fan.on && fan.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => patchFan({ mode: m.id, on: true })}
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

        <button
          type="button"
          onClick={() => patchFan({ oscillate: !fan.oscillate })}
          title="Đảo gió"
          className={`w-[36px] h-[36px] rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 border ${
            fan.oscillate && fan.on
              ? 'bg-[#b3e1ff]/25 border-[#b3e1ff]/45 text-[#b3e1ff]'
              : 'bg-white/8 border-white/10 text-[#b5c7cb] hover:bg-white/15'
          }`}
        >
          <MoveHorizontal className="w-[15px] h-[15px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() => patchFan({ led: !fan.led })}
          title="Đèn báo"
          className={`w-[36px] h-[36px] rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 border ${
            fan.led && fan.on
              ? 'bg-[#ffe2a4]/22 border-[#ffe2a4]/45 text-[#ffe2a4]'
              : 'bg-white/8 border-white/10 text-[#b5c7cb] hover:bg-white/15'
          }`}
        >
          <Lightbulb className="w-[15px] h-[15px]" strokeWidth={1.8} />
        </button>
      </div>
    </CardShell>
  );
};
