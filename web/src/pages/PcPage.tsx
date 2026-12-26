import React from 'react';
import { Cpu, MemoryStick, HardDrive, Network, Clock, RefreshCw } from 'lucide-react';
import { useDashboardStore } from '@/store/dashboardStore';
import { formatBytes, formatRate, formatUptime } from '@/lib/format';
import { apiRequest } from '@/lib/api';

const Sparkline: React.FC<{
  values: Array<number | null>;
  color: string;
  max?: number;
  label: string;
  currentText: string;
}> = ({ values, color, max = 100, label, currentText }) => {
  const w = 260;
  const h = 68;
  const clean = values.map((v) => (v === null || !Number.isFinite(v) ? 0 : Math.min(max, Math.max(0, v))));
  const points =
    clean.length > 1
      ? clean
          .map((v, i) => {
            const x = (i / (clean.length - 1)) * w;
            const y = h - (v / max) * (h - 6) - 3;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : `0,${h - 3} ${w},${h - 3}`;

  const fillPoints = `0,${h} ${points} ${w},${h}`;

  return (
    <div className="glass-card p-3.5 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-[#c5d6da]">{label}</span>
        <span className="text-[13px] font-semibold text-white tabular-nums">{currentText}</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[68px]" preserveAspectRatio="none">
        <line x1="0" y1={h * 0.25} x2={w} y2={h * 0.25} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
        <line x1="0" y1={h * 0.5} x2={w} y2={h * 0.5} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
        <line x1="0" y1={h * 0.75} x2={w} y2={h * 0.75} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
        <polygon points={fillPoints} fill={color} opacity="0.16" />
        <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <div className="flex items-center justify-between text-[9px] text-[#a9bcc1]">
        <span>5 phút trước</span>
        <span>Hiện tại</span>
      </div>
    </div>
  );
};

export const PcPage: React.FC = () => {
  const pc = useDashboardStore((s) => s.topics.pc.data);
  const history = pc?.history ?? [];

  const maxNet = Math.max(
    100,
    ...history.map((p) => Math.max(p.netRxKBps, p.netTxKBps))
  );

  return (
    <div className="h-full w-full flex flex-col gap-3 overflow-y-auto thin-scroll pr-1">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[16px] font-semibold text-white">Thông số PC Realtime</h2>
          <div className="text-[10.5px] text-[#a9bcc1] mt-0.5 truncate">
            {pc ? `${pc.cpuModel} · ${pc.gpuName || 'GPU --'}` : 'Đang đọc thông số phần cứng...'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void apiRequest('/api/refresh/pc', { method: 'POST', auth: true }).catch(() => {})}
          className="glass-btn px-2.5 h-[32px] text-[10.5px] text-[#dce8eb] flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Làm mới
        </button>
      </div>

      {/* Summary pills */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <div className="glass-card p-3 flex items-center gap-2.5">
          <Cpu className="w-5 h-5 text-[#a8eeb8] shrink-0" />
          <div className="min-w-0">
            <div className="text-[9.5px] text-[#a9bcc1]">CPU ({pc?.cpuCores ?? '--'} luồng)</div>
            <div className="text-[14px] font-semibold text-white tabular-nums">
              {pc?.cpuLoadPct !== null && pc?.cpuLoadPct !== undefined ? `${Math.round(pc.cpuLoadPct)}%` : '--'}
              <span className="text-[10px] font-normal text-[#a9bcc1] ml-1.5">
                {pc?.cpuTempC !== null && pc?.cpuTempC !== undefined ? `${Math.round(pc.cpuTempC)}°C` : '--°C'}
              </span>
            </div>
          </div>
        </div>

        <div className="glass-card p-3 flex items-center gap-2.5">
          <MemoryStick className="w-5 h-5 text-[#b3e1ff] shrink-0" />
          <div className="min-w-0">
            <div className="text-[9.5px] text-[#a9bcc1]">RAM</div>
            <div className="text-[14px] font-semibold text-white tabular-nums">
              {pc?.ramUsedPct !== null && pc?.ramUsedPct !== undefined ? `${Math.round(pc.ramUsedPct)}%` : '--'}
              <span className="text-[10px] font-normal text-[#a9bcc1] ml-1">
                {pc?.ramUsedGb ? `${pc.ramUsedGb.toFixed(1)}/${pc.ramTotalGb?.toFixed(0)}G` : ''}
              </span>
            </div>
          </div>
        </div>

        <div className="glass-card p-3 flex items-center gap-2.5">
          <Network className="w-5 h-5 text-[#ffe2a4] shrink-0" />
          <div className="min-w-0">
            <div className="text-[9.5px] text-[#a9bcc1]">Mạng (RX / TX)</div>
            <div className="text-[11px] font-semibold text-white tabular-nums truncate">
              {pc ? `${formatRate(pc.netRxKBps)} / ${formatRate(pc.netTxKBps)}` : '--'}
            </div>
          </div>
        </div>

        <div className="glass-card p-3 flex items-center gap-2.5">
          <Clock className="w-5 h-5 text-[#c5d6da] shrink-0" />
          <div className="min-w-0">
            <div className="text-[9.5px] text-[#a9bcc1]">Uptime</div>
            <div className="text-[13px] font-semibold text-white tabular-nums">
              {pc ? formatUptime(pc.uptimeSec) : '--'}
            </div>
          </div>
        </div>
      </div>

      {/* 5-min Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Sparkline
          label="CPU Load (5 phút)"
          values={history.map((p) => p.cpuPct)}
          color="#a8eeb8"
          currentText={pc?.cpuLoadPct !== null && pc?.cpuLoadPct !== undefined ? `${Math.round(pc.cpuLoadPct)}%` : '--'}
        />
        <Sparkline
          label={`GPU Load (${pc?.gpuSource || 'none'})`}
          values={history.map((p) => p.gpuPct)}
          color="#b3e1ff"
          currentText={pc?.gpuLoadPct !== null && pc?.gpuLoadPct !== undefined ? `${Math.round(pc.gpuLoadPct)}%` : '--'}
        />
        <Sparkline
          label="RAM Usage (5 phút)"
          values={history.map((p) => p.ramPct)}
          color="#6990b9"
          currentText={pc?.ramUsedPct !== null && pc?.ramUsedPct !== undefined ? `${Math.round(pc.ramUsedPct)}%` : '--'}
        />
        <Sparkline
          label="Download Speed (RX)"
          values={history.map((p) => p.netRxKBps)}
          max={maxNet}
          color="#ffe2a4"
          currentText={pc ? formatRate(pc.netRxKBps) : '--'}
        />
      </div>

      {/* Disks */}
      <div className="glass-card p-3.5">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-white">
            <HardDrive className="w-4 h-4 text-[#b3e1ff]" /> Ổ đĩa
          </div>
          <span className="text-[10px] text-[#a9bcc1]">
            Nhiệt độ CPU/LHM: {pc?.lhmConnected ? 'Đã kết nối' : 'Chưa kết nối (hiện --)'}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {(pc?.disks ?? []).map((d) => (
            <div key={d.mount} className="p-2.5 rounded-xl bg-white/5 border border-white/10">
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-semibold text-white">
                  {d.mount} {d.label ? `(${d.label})` : ''}
                </span>
                <span className="text-[9.5px] px-1.5 py-[1px] rounded bg-white/10 text-[#b3e1ff]">
                  {d.mediaType}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-[#a9bcc1] tabular-nums mb-1.5">
                <span>
                  {formatBytes(d.usedBytes)} / {formatBytes(d.sizeBytes)}
                </span>
                <span className="text-white font-semibold">{Math.round(d.usedPct)}%</span>
              </div>
              <div className="h-[4px] rounded-full bg-white/12 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#6990b9]"
                  style={{ width: `${Math.min(100, d.usedPct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
