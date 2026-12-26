import React, { useEffect, useState } from 'react';
import {
  Sun,
  CloudSun,
  Cloud,
  CloudRain,
  CloudLightning,
  CloudFog,
  Moon,
  Search,
  Bell,
} from 'lucide-react';
import { useDashboardStore } from '@/store/dashboardStore';
import {
  formatClockHHMM,
  formatVietnameseDate,
  formatVietnameseGreeting,
  usageHomeColor,
} from '@/lib/format';
import { YouTubeMusicCard } from '@/cards/YouTubeMusicCard';
import { UpcomingCard } from '@/cards/UpcomingCard';

export const LeftColumn: React.FC = () => {
  const [now, setNow] = useState(() => new Date());
  const weather = useDashboardStore((s) => s.topics.weather.data);
  const weatherStatus = useDashboardStore((s) => s.topics.weather.status);
  const usage = useDashboardStore((s) => s.topics.usage.data);
  const alerts = useDashboardStore((s) => s.alerts);
  const readAlertIds = useDashboardStore((s) => s.prefs.readAlertIds);
  const setSearchOpen = useDashboardStore((s) => s.setSearchOpen);
  const setNotificationsOpen = useDashboardStore((s) => s.setNotificationsOpen);
  const setUsagePopupOpen = useDashboardStore((s) => s.setUsagePopupOpen);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const unreadCount = alerts.filter((a) => !a.read && !readAlertIds.includes(a.id)).length;
  const lowest = usage?.lowestWindow ?? null;
  const ringColor = usageHomeColor(lowest ? lowest.remainingPct : null);
  const ringR = 7.5;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset =
    lowest !== null ? ringC * (1 - Math.min(100, Math.max(0, lowest.remainingPct)) / 100) : ringC;

  const renderWeatherIcon = () => {
    const cls = 'w-[18px] h-[18px] text-[#ffe2a4] shrink-0';
    switch (weather?.conditionIcon) {
      case 'sun':
        return <Sun className={cls} strokeWidth={1.7} />;
      case 'cloud':
        return <Cloud className="w-[18px] h-[18px] text-[#c7d8dc] shrink-0" strokeWidth={1.7} />;
      case 'rain':
        return <CloudRain className="w-[18px] h-[18px] text-[#b3e1ff] shrink-0" strokeWidth={1.7} />;
      case 'storm':
        return <CloudLightning className="w-[18px] h-[18px] text-[#ffe2a4] shrink-0" strokeWidth={1.7} />;
      case 'fog':
        return <CloudFog className="w-[18px] h-[18px] text-[#c7d8dc] shrink-0" strokeWidth={1.7} />;
      case 'moon':
        return <Moon className="w-[18px] h-[18px] text-[#b3e1ff] shrink-0" strokeWidth={1.7} />;
      default:
        return <CloudSun className={cls} strokeWidth={1.7} />;
    }
  };

  return (
    <div className="flex flex-col justify-between h-full w-full select-none">
      {/* Top: Greeting, Big Clock, Date, Weather */}
      <div>
        <div className="text-[11px] font-medium text-[#d4e2e6]">
          {formatVietnameseGreeting(now)}
        </div>
        <div className="text-[62px] font-light leading-[0.98] tracking-[-0.03em] text-white mt-1 tabular-nums">
          {formatClockHHMM(now)}
        </div>
        <div className="text-[11.5px] font-medium text-[#d4e2e6] mt-1.5">
          {formatVietnameseDate(now)}
        </div>

        <div className="flex items-center gap-2 mt-2.5 text-[11px] text-[#d4e2e6] tabular-nums">
          {renderWeatherIcon()}
          {weather ? (
            <div className="flex items-baseline gap-1.5 min-w-0 truncate">
              <span className="text-[17px] font-normal text-white leading-none">
                {Math.round(weather.tempC)}°
              </span>
              <span className="text-[10px] text-[#c5d6da] truncate">
                {weather.conditionText}, {Math.round(weather.minC)}–{Math.round(weather.maxC)}°
              </span>
            </div>
          ) : (
            <span className="text-[10.5px] text-[#a9bcc1]">
              {weatherStatus === 'error' ? '-- Lỗi thời tiết' : 'Đang tải thời tiết...'}
            </span>
          )}
        </div>
      </div>

      {/* Middle: YouTube Music Card */}
      <div className="my-2">
        <YouTubeMusicCard />
      </div>

      {/* Lower: Sắp tới */}
      <div className="mb-2">
        <UpcomingCard />
      </div>

      {/* Bottom: Search, Bell with Badge, and compact Usage chip */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          title="Tìm kiếm"
          className="glass-pill w-[38px] h-[38px] rounded-full flex items-center justify-center text-[#dce8eb] hover:text-white cursor-pointer shrink-0"
        >
          <Search className="w-[15px] h-[15px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() => setNotificationsOpen(true)}
          title="Thông báo"
          className="glass-pill relative w-[38px] h-[38px] rounded-full flex items-center justify-center text-[#dce8eb] hover:text-white cursor-pointer shrink-0"
        >
          <Bell className="w-[15px] h-[15px]" strokeWidth={1.8} />
          {unreadCount > 0 && (
            <span className="absolute -top-[2px] -right-[2px] min-w-[16px] h-[16px] px-1 rounded-full bg-[#e86e6e] text-[9px] font-bold text-white flex items-center justify-center tabular-nums shadow">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setUsagePopupOpen(true)}
          title="Xem nhanh AI Usage (kiểu Antigravity)"
          className="glass-pill flex-1 min-w-0 h-[38px] rounded-full px-2.5 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" className="shrink-0 -rotate-90">
            <circle cx="10" cy="10" r={ringR} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="2.2" />
            {lowest !== null && (
              <circle
                cx="10"
                cy="10"
                r={ringR}
                fill="none"
                stroke={ringColor}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray={ringC}
                strokeDashoffset={ringOffset}
              />
            )}
          </svg>
          <span className="text-[10.5px] font-semibold text-[#f2f6f7] tabular-nums truncate">
            {lowest !== null ? `${Math.round(lowest.remainingPct)}% left` : 'Usage --'}
          </span>
        </button>
      </div>
    </div>
  );
};
