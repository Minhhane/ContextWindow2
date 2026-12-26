import React, { useState } from 'react';
import { Lightbulb, Power, Snowflake, Sparkles } from 'lucide-react';
import { useDashboardStore } from '@/store/dashboardStore';
import { apiRequest } from '@/lib/api';

const DEFAULT_LIGHTS = {
  center: false,
  kitchen: true,
  cabinet: true,
};

export const LightsControlCard: React.FC = () => {
  const devices = useDashboardStore((s) => s.topics.devices.data);
  const [acTimerOpen, setAcTimerOpen] = useState(false);

  const lights = devices?.lights ?? DEFAULT_LIGHTS;
  const deskLampPct = devices?.deskLampPct ?? 100;
  const screenLedPct = devices?.screenLedPct ?? 55;
  const ac = devices?.ac ?? { on: false, timerMinutes: null, tempC: 25 };

  const activeCount = (lights.center ? 1 : 0) + (lights.kitchen ? 1 : 0) + (lights.cabinet ? 1 : 0);

  const sendPatch = async (patch: Record<string, unknown>) => {
    try {
      await apiRequest('/api/devices/state', {
        method: 'POST',
        auth: true,
        body: JSON.stringify(patch),
      });
    } catch {
      // handled gracefully
    }
  };

  const toggleAllLights = () => {
    const turnOn = activeCount === 0;
    sendPatch({ lights: { center: turnOn, kitchen: turnOn, cabinet: turnOn } });
  };

  const handleDimmerClick = (
    e: React.MouseEvent<HTMLDivElement>,
    key: 'deskLampPct' | 'screenLedPct'
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.round(Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100)));
    const snapped = pct < 8 ? 0 : pct > 94 ? 100 : pct;
    sendPatch({ [key]: snapped });
  };

  return (
    <div className="h-[256px] flex flex-col justify-between gap-[10px]">
      {/* Đèn phòng */}
      <div className="glass-card relative px-[13px] py-[11px] h-[108px] flex flex-col justify-between">
        <span className="pointer-events-none absolute top-[6px] right-[48px] px-1.5 py-[1px] rounded-full text-[8px] font-semibold uppercase bg-white/10 border border-white/12 text-[#a9bcc1]">
          Demo
        </span>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-[15px] h-[15px] text-[#ffe2a4]" strokeWidth={1.8} />
            <div>
              <div className="text-[11.5px] font-semibold text-[#f2f6f7] leading-tight">
                Đèn phòng
              </div>
              <div className="text-[9.5px] text-[#a9bcc1] tabular-nums">
                {activeCount}/3 đang bật
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleAllLights}
            title="Bật/Tắt tất cả đèn phòng"
            className={`w-[30px] h-[30px] rounded-full flex items-center justify-center transition-all cursor-pointer ${
              activeCount > 0
                ? 'bg-[#ffe2a4] text-[#3a2f15] shadow-[0_0_12px_rgba(255,226,164,0.35)]'
                : 'bg-white/10 text-[#a9bcc1] border border-white/15'
            }`}
          >
            <Power className="w-[13px] h-[13px]" strokeWidth={2.2} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-[8px]">
          {[
            { key: 'center' as const, label: 'Đèn giữa' },
            { key: 'kitchen' as const, label: 'Đèn bếp' },
            { key: 'cabinet' as const, label: 'Đèn tủ' },
          ].map(({ key, label }) => {
            const on = lights[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => sendPatch({ lights: { ...lights, [key]: !on } })}
                className={`relative h-[44px] rounded-[13px] border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                  on
                    ? 'bg-gradient-to-b from-[#667d82]/75 to-[#44595e]/75 border-[#b8d4d8]/45 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                    : 'bg-white/6 border-white/10 text-[#a9bcc1] hover:bg-white/10'
                }`}
              >
                <Lightbulb
                  className={`w-[12px] h-[12px] ${on ? 'text-[#f2f6f7]' : 'text-[#899fa5]'}`}
                  strokeWidth={1.8}
                />
                <span className="text-[9.5px] font-medium leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Đèn bàn & LED màn hình */}
      <div className="grid grid-cols-2 gap-[10px] h-[78px]">
        {/* Đèn bàn */}
        <div
          onClick={(e) => handleDimmerClick(e, 'deskLampPct')}
          role="slider"
          aria-label="Độ sáng đèn bàn"
          aria-valuenow={deskLampPct}
          aria-valuemin={0}
          aria-valuemax={100}
          tabIndex={0}
          title="Nhấn vào thanh ngang để chỉnh độ sáng (0–100%)"
          className="glass-card relative overflow-hidden p-[11px] flex flex-col justify-between cursor-ew-resize select-none"
        >
          <div
            className="pointer-events-none absolute inset-y-0 left-0 transition-all duration-150"
            style={{
              width: `${deskLampPct}%`,
              background:
                'linear-gradient(90deg, rgba(110,98,74,0.45) 0%, rgba(164,152,126,0.34) 100%)',
            }}
          />
          <Lightbulb className="relative z-10 w-[14px] h-[14px] text-[#ffe2a4]" strokeWidth={1.7} />
          <div className="relative z-10">
            <div className="text-[11px] font-medium text-[#f2f6f7] leading-tight">Đèn bàn</div>
            <div className="text-[9.5px] text-[#dbe6e9]/85 tabular-nums mt-0.5">{deskLampPct}%</div>
          </div>
        </div>

        {/* LED màn hình */}
        <div
          onClick={(e) => handleDimmerClick(e, 'screenLedPct')}
          role="slider"
          aria-label="Độ sáng LED màn hình"
          aria-valuenow={screenLedPct}
          aria-valuemin={0}
          aria-valuemax={100}
          tabIndex={0}
          title="Nhấn vào thanh ngang để chỉnh độ sáng LED (0–100%)"
          className="glass-card relative overflow-hidden p-[11px] flex flex-col justify-between cursor-ew-resize select-none"
        >
          <div
            className="pointer-events-none absolute inset-y-0 left-0 transition-all duration-150"
            style={{
              width: `${screenLedPct}%`,
              background:
                'linear-gradient(90deg, rgba(154,82,66,0.52) 0%, rgba(196,120,76,0.38) 100%)',
            }}
          />
          <Sparkles className="relative z-10 w-[14px] h-[14px] text-[#f4b08e]" strokeWidth={1.7} />
          <div className="relative z-10">
            <div className="text-[11px] font-medium text-[#f2f6f7] leading-tight">LED màn hình</div>
            <div className="text-[9.5px] text-[#dbe6e9]/85 tabular-nums mt-0.5">{screenLedPct}%</div>
          </div>
        </div>
      </div>

      {/* Điều hòa */}
      <div className="glass-card relative h-[50px] px-[13px] flex items-center justify-between">
        <button
          type="button"
          onClick={() => setAcTimerOpen((v) => !v)}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <Snowflake
            className={`w-[16px] h-[16px] ${ac.on ? 'text-[#b3e1ff]' : 'text-[#b5c7cb]'}`}
            strokeWidth={1.7}
          />
          <div>
            <div className="text-[11px] font-semibold text-[#f2f6f7] leading-tight">Điều hòa</div>
            <div className="text-[9.5px] text-[#a9bcc1] tabular-nums">
              {ac.timerMinutes
                ? `Hẹn tắt sau ${ac.timerMinutes} phút`
                : ac.on
                  ? `Đang bật · ${ac.tempC}°C`
                  : 'Chạm để hẹn giờ'}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => sendPatch({ ac: { ...ac, on: true } })}
            className={`h-[28px] px-3 rounded-[9px] text-[10px] font-medium transition-all cursor-pointer border ${
              ac.on
                ? 'bg-[#b3e1ff]/25 border-[#b3e1ff]/45 text-white'
                : 'bg-white/8 border-white/12 text-[#dbe6e9] hover:bg-white/14'
            }`}
          >
            Bật
          </button>
          <button
            type="button"
            onClick={() => sendPatch({ ac: { ...ac, on: false, timerMinutes: null } })}
            className={`h-[28px] px-3 rounded-[9px] text-[10px] font-medium transition-all cursor-pointer border ${
              !ac.on
                ? 'bg-white/16 border-white/20 text-white'
                : 'bg-white/6 border-white/10 text-[#a9bcc1] hover:bg-white/12'
            }`}
          >
            Tắt
          </button>
        </div>

        {acTimerOpen && (
          <div className="absolute bottom-[54px] left-0 z-30 glass-card bg-[#0e232c]/95 p-2.5 flex items-center gap-1.5 shadow-2xl border-white/20">
            <span className="text-[10px] text-[#a9bcc1] mr-1">Hẹn giờ:</span>
            {[30, 60, 120].map((min) => (
              <button
                key={min}
                type="button"
                onClick={() => {
                  sendPatch({ ac: { ...ac, on: true, timerMinutes: min } });
                  setAcTimerOpen(false);
                }}
                className="glass-btn px-2 py-1 text-[10px] text-white cursor-pointer tabular-nums"
              >
                {min}p
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                sendPatch({ ac: { ...ac, timerMinutes: null } });
                setAcTimerOpen(false);
              }}
              className="glass-btn px-2 py-1 text-[10px] text-[#e89a9a] cursor-pointer"
            >
              Xoá
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
