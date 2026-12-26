import React from 'react';
import { Wifi, ArrowDown, ArrowUp, Globe, RefreshCw } from 'lucide-react';
import { useDashboardStore } from '@/store/dashboardStore';
import { formatRate } from '@/lib/format';
import { apiRequest } from '@/lib/api';

export const NetworkPage: React.FC = () => {
  const pc = useDashboardStore((s) => s.topics.pc.data);

  return (
    <div className="h-full w-full flex flex-col gap-3 overflow-y-auto thin-scroll pr-1">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[16px] font-semibold text-white">Mạng (Realtime)</h2>
          <div className="text-[10.5px] text-[#a9bcc1] mt-0.5">
            Thông số giao diện mạng thật từ Windows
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

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        <div className="glass-card p-3.5 flex items-center gap-3">
          <ArrowDown className="w-5 h-5 text-[#a8eeb8]" />
          <div>
            <div className="text-[10px] text-[#a9bcc1]">Tốc độ tải xuống (RX)</div>
            <div className="text-[15px] font-semibold text-white tabular-nums">
              {pc ? formatRate(pc.netRxKBps) : '--'}
            </div>
          </div>
        </div>

        <div className="glass-card p-3.5 flex items-center gap-3">
          <ArrowUp className="w-5 h-5 text-[#b3e1ff]" />
          <div>
            <div className="text-[10px] text-[#a9bcc1]">Tốc độ tải lên (TX)</div>
            <div className="text-[15px] font-semibold text-white tabular-nums">
              {pc ? formatRate(pc.netTxKBps) : '--'}
            </div>
          </div>
        </div>

        <div className="glass-card p-3.5 flex items-center gap-3">
          <Globe
            className={`w-5 h-5 ${pc?.internetReachable ? 'text-[#a8eeb8]' : 'text-[#e89a9a]'}`}
          />
          <div>
            <div className="text-[10px] text-[#a9bcc1]">Internet</div>
            <div className="text-[14px] font-semibold text-white">
              {pc ? (pc.internetReachable ? 'Đã kết nối' : 'Ngoại tuyến') : '--'}
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card p-4 flex flex-col gap-2.5">
        <div className="text-[12.5px] font-semibold text-white">Giao diện mạng</div>
        {!pc || pc.interfaces.length === 0 ? (
          <div className="text-[11px] text-[#a9bcc1] py-4 text-center">Chưa có dữ liệu...</div>
        ) : (
          pc.interfaces.map((nic) => (
            <div
              key={`${nic.iface}-${nic.mac}`}
              className="p-3 rounded-xl bg-white/5 border border-white/10 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Wifi
                  className={`w-4 h-4 shrink-0 ${
                    nic.operstate === 'up' ? 'text-[#a8eeb8]' : 'text-[#a9bcc1]'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-[11.5px] font-semibold text-white truncate">
                    {nic.ifaceName || nic.iface}
                  </div>
                  <div className="text-[10px] text-[#a9bcc1] tabular-nums">
                    IP: {nic.ip4 || '--'} · MAC: {nic.mac || '--'}
                  </div>
                </div>
              </div>
              <div className="text-right text-[10px] text-[#c5d6da] tabular-nums">
                <div>{nic.speedMbps ? `${nic.speedMbps} Mbps` : nic.operstate}</div>
                <div className="text-[#a9bcc1]">
                  ↓ {formatRate(nic.rxKBps)} · ↑ {formatRate(nic.txKBps)}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
