import React, { useState } from 'react';
import {
  Briefcase,
  Gamepad2,
  Film,
  Moon,
  DoorOpen,
  LightbulbOff,
  Maximize,
  Sun,
  Monitor,
  RefreshCw,
  Lock,
  Sparkles,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import type { SceneId } from '@shared/types';
import { useDashboardStore } from '@/store/dashboardStore';
import { apiRequest } from '@/lib/api';
import { AirPurifierCard } from '@/cards/AirPurifierCard';
import { FanLumiasCard } from '@/cards/FanLumiasCard';
import { LightsControlCard } from '@/cards/LightsControlCard';

export const RoomsPage: React.FC = () => (
  <div className="h-full w-full flex flex-col gap-3 overflow-y-auto thin-scroll pr-1">
    <div className="flex items-center justify-between">
      <div>
        <h2 className="text-[16px] font-semibold text-white">Phòng làm việc</h2>
        <div className="text-[10.5px] text-[#a9bcc1] mt-0.5">
          Thiết bị hiện chạy qua MockAdapter (nhãn Demo) — sẵn sàng thay bằng HomeAssistantAdapter
        </div>
      </div>
      <span className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold uppercase bg-white/10 border border-white/15 text-[#a9bcc1]">
        Demo
      </span>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <AirPurifierCard />
      <FanLumiasCard />
    </div>
    <LightsControlCard />
  </div>
);

const SCENE_CARDS: Array<{
  id: SceneId;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'work', label: 'Làm việc', desc: 'Đèn sáng 100%, máy lọc Tự động, quạt mức 4', icon: Briefcase },
  { id: 'game', label: 'Chơi game', desc: 'LED màn hình 90%, đèn giữa tắt, quạt mức 5', icon: Gamepad2 },
  { id: 'movie', label: 'Xem phim', desc: 'Giảm đèn còn 20%, mở rộng trình phát YouTube', icon: Film },
  { id: 'sleep', label: 'Đi ngủ', desc: 'Tắt hết đèn, máy lọc & quạt chuyển chế độ Ngủ', icon: Moon },
  { id: 'away', label: 'Ra ngoài', desc: 'Tắt đèn, quạt, điều hoà (giữ máy lọc chạy nhẹ)', icon: DoorOpen },
  { id: 'lights_off', label: 'Tắt đèn', desc: 'Tắt toàn bộ đèn phòng và đèn bàn ngay lập tức', icon: LightbulbOff },
];

export const ScenesPage: React.FC = () => {
  const activeScene = useDashboardStore((s) => s.topics.devices.data?.activeScene ?? null);
  const setYtExpanded = useDashboardStore((s) => s.setYtExpanded);

  const run = async (id: SceneId) => {
    try {
      await apiRequest('/api/devices/scene', {
        method: 'POST',
        auth: true,
        body: JSON.stringify({ sceneId: id }),
      });
      if (id === 'movie') setYtExpanded(true);
    } catch {
      // ignore
    }
  };

  return (
    <div className="h-full w-full flex flex-col gap-3 overflow-y-auto thin-scroll pr-1">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[16px] font-semibold text-white">Cảnh (Scenes)</h2>
          <div className="text-[10.5px] text-[#a9bcc1] mt-0.5">
            Chuyển nhanh trạng thái các thẻ Demo. Không có cảnh nào tự tắt PC.
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold uppercase bg-white/10 border border-white/15 text-[#a9bcc1]">
          Demo
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        {SCENE_CARDS.map(({ id, label, desc, icon: Icon }) => {
          const active = activeScene === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => void run(id)}
              className={`glass-card p-4 text-left flex flex-col gap-2 transition-all cursor-pointer ${
                active ? 'border-[#a8eeb8]/55 bg-[#a8eeb8]/12' : 'hover:bg-white/10'
              }`}
            >
              <div className="flex items-center justify-between">
                <Icon className={`w-5 h-5 ${active ? 'text-[#a8eeb8]' : 'text-[#b3e1ff]'}`} />
                {active && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#a8eeb8]/25 text-[#d7ffe0]">
                    Đang áp dụng
                  </span>
                )}
              </div>
              <div className="text-[13px] font-semibold text-white">{label}</div>
              <div className="text-[10.5px] text-[#a9bcc1] leading-snug">{desc}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const ButtonsPage: React.FC = () => {
  const setYtExpanded = useDashboardStore((s) => s.setYtExpanded);
  const setUsagePopupOpen = useDashboardStore((s) => s.setUsagePopupOpen);
  const setCustomizeOpen = useDashboardStore((s) => s.setCustomizeOpen);
  const [msg, setMsg] = useState<string | null>(null);

  const flash = (m: string) => {
    setMsg(m);
    window.setTimeout(() => setMsg(null), 2200);
  };

  const actions = [
    {
      label: 'Làm mới toàn bộ dữ liệu',
      desc: 'Gọi lại PC, thời tiết, lịch và AI Usage ngay lập tức',
      icon: RefreshCw,
      onClick: async () => {
        await apiRequest('/api/refresh/all', { method: 'POST', auth: true });
        flash('Đã gửi yêu cầu làm mới tất cả');
      },
    },
    {
      label: 'Mở nhanh popup AI Usage',
      desc: 'Hiển thị quota Antigravity theo kiểu popup gốc',
      icon: Sparkles,
      onClick: async () => {
        setUsagePopupOpen(true);
      },
    },
    {
      label: 'Mở trình phát YouTube',
      desc: 'Mở khung video YouTube ngay trên dashboard',
      icon: Film,
      onClick: async () => {
        setYtExpanded(true);
      },
    },
    {
      label: 'Khoá màn hình Windows',
      desc: 'Thực thi lệnh cố định LockWorkStation',
      icon: Lock,
      onClick: async () => {
        try {
          await apiRequest('/api/power/lock', { method: 'POST', auth: true });
          flash('Đã khoá màn hình');
        } catch (e) {
          flash(e instanceof Error ? e.message : 'Lỗi khoá máy');
        }
      },
    },
    {
      label: 'Tùy chỉnh bố cục Home',
      desc: 'Ẩn/hiện, đổi chỗ hoặc đổi sang thẻ AI Usage',
      icon: Monitor,
      onClick: async () => {
        setCustomizeOpen(true);
      },
    },
    {
      label: 'Tắt toàn bộ đèn (Demo)',
      desc: 'Áp dụng nhanh cảnh tắt đèn',
      icon: LightbulbOff,
      onClick: async () => {
        await apiRequest('/api/devices/scene', {
          method: 'POST',
          auth: true,
          body: JSON.stringify({ sceneId: 'lights_off' }),
        });
        flash('Đã tắt toàn bộ đèn Demo');
      },
    },
  ];

  return (
    <div className="h-full w-full flex flex-col gap-3 overflow-y-auto thin-scroll pr-1">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[16px] font-semibold text-white">Nút bấm nhanh</h2>
          <div className="text-[10.5px] text-[#a9bcc1] mt-0.5">
            Tác vụ một chạm (mọi nút đều hoạt động thật)
          </div>
        </div>
        {msg && (
          <span className="text-[10.5px] text-[#a8eeb8] bg-[#a8eeb8]/12 border border-[#a8eeb8]/30 px-2.5 py-1 rounded-full">
            {msg}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        {actions.map(({ label, desc, icon: Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={() => void onClick()}
            className="glass-card p-4 text-left hover:bg-white/10 transition-colors cursor-pointer flex flex-col gap-2"
          >
            <Icon className="w-5 h-5 text-[#b3e1ff]" />
            <div className="text-[12.5px] font-semibold text-white">{label}</div>
            <div className="text-[10.5px] text-[#a9bcc1] leading-snug">{desc}</div>
          </button>
        ))}
      </div>
    </div>
  );
};

export const TabletPage: React.FC = () => {
  const prefs = useDashboardStore((s) => s.prefs);
  const updatePrefs = useDashboardStore((s) => s.updatePrefs);
  const setScreensaverOpen = useDashboardStore((s) => s.setScreensaverOpen);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="h-full w-full flex flex-col gap-3 overflow-y-auto thin-scroll pr-1">
      <div>
        <h2 className="text-[16px] font-semibold text-white">Tablet &amp; Hiển thị</h2>
        <div className="text-[10.5px] text-[#a9bcc1] mt-0.5">
          Điều chỉnh tỉ lệ khung 1046×640, chế độ đêm dịu và màn hình chờ
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          className="glass-card p-4 text-left hover:bg-white/10 flex items-center gap-3 cursor-pointer"
        >
          <Maximize className="w-5 h-5 text-[#b3e1ff]" />
          <div>
            <div className="text-[12.5px] font-semibold text-white">Bật / Tắt Toàn màn hình</div>
            <div className="text-[10.5px] text-[#a9bcc1]">Tối ưu cho màn hình phụ hoặc tablet</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => updatePrefs({ dimMode: !prefs.dimMode })}
          className="glass-card p-4 text-left hover:bg-white/10 flex items-center gap-3 cursor-pointer"
        >
          {prefs.dimMode ? (
            <Sun className="w-5 h-5 text-[#ffe2a4]" />
          ) : (
            <Moon className="w-5 h-5 text-[#ffe2a4]" />
          )}
          <div>
            <div className="text-[12.5px] font-semibold text-white">
              Chế độ đêm dịu: {prefs.dimMode ? 'Đang bật' : 'Đang tắt'}
            </div>
            <div className="text-[10.5px] text-[#a9bcc1]">Giảm độ chói khi để bàn buổi tối</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            updatePrefs({ scaleMode: prefs.scaleMode === 'fit' ? 'fill' : 'fit' })
          }
          className="glass-card p-4 text-left hover:bg-white/10 flex items-center gap-3 cursor-pointer"
        >
          <Monitor className="w-5 h-5 text-[#a8eeb8]" />
          <div>
            <div className="text-[12.5px] font-semibold text-white">
              Chế độ scale: {prefs.scaleMode === 'fit' ? 'Vừa khung (có lề)' : 'Tràn khung'}
            </div>
            <div className="text-[10.5px] text-[#a9bcc1]">Giữ nguyên tỷ lệ 1046×640</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setScreensaverOpen(true)}
          className="glass-card p-4 text-left hover:bg-white/10 flex items-center gap-3 cursor-pointer"
        >
          <Clock className="w-5 h-5 text-[#c5d6da]" />
          <div>
            <div className="text-[12.5px] font-semibold text-white">Màn hình chờ đồng hồ</div>
            <div className="text-[10.5px] text-[#a9bcc1]">Chạm bất kỳ đâu để quay lại</div>
          </div>
        </button>
      </div>

      <div className="glass-card p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#a8eeb8] shrink-0 mt-0.5" />
        <div>
          <div className="text-[12px] font-semibold text-white">Truy cập từ LAN / Tablet khác</div>
          <div className="text-[10.5px] text-[#a9bcc1] leading-relaxed mt-0.5">
            Mặc định server chỉ bind vào <code className="text-white">127.0.0.1</code> để bảo vệ máy tính và token API. Mở từ LAN đang <strong>TẮT</strong> mặc định vì chưa bật xác thực mật khẩu.
          </div>
        </div>
      </div>
    </div>
  );
};
