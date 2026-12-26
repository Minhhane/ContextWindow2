import React from 'react';
import { Briefcase, Moon, Sunset, CalendarClock } from 'lucide-react';
import { useDashboardStore } from '@/store/dashboardStore';
import { formatEventTime } from '@/lib/format';

export const UpcomingCard: React.FC = () => {
  const calendar = useDashboardStore((s) => s.topics.calendar.data);
  const setActivePage = useDashboardStore((s) => s.setActivePage);

  const items = calendar?.upcoming ?? [];

  const getIcon = (title: string) => {
    const low = title.toLowerCase();
    if (low.includes('đèn') || low.includes('hoàng hôn') || low.includes('tối')) {
      return <Sunset className="w-[14px] h-[14px] text-[#c7d8dc] shrink-0" strokeWidth={1.6} />;
    }
    if (low.includes('ngủ')) {
      return <Moon className="w-[14px] h-[14px] text-[#c7d8dc] shrink-0" strokeWidth={1.6} />;
    }
    if (low.includes('làm việc') || low.includes('họp') || low.includes('work')) {
      return <Briefcase className="w-[14px] h-[14px] text-[#c7d8dc] shrink-0" strokeWidth={1.6} />;
    }
    return <CalendarClock className="w-[14px] h-[14px] text-[#c7d8dc] shrink-0" strokeWidth={1.6} />;
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setActivePage('calendar')}
        className="text-left text-[11px] font-semibold text-[#e6f0f2] hover:text-white cursor-pointer"
      >
        Sắp tới
      </button>

      {items.length === 0 ? (
        <div className="text-[10.5px] text-[#a9bcc1] py-1">Không có sự kiện sắp tới</div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {items.slice(0, 3).map((ev) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => setActivePage('calendar')}
              className="flex items-start justify-between gap-2 text-left group cursor-pointer"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="mt-0.5">{getIcon(ev.title)}</div>
                <span className="text-[10.5px] leading-snug text-[#d4e2e6] group-hover:text-white line-clamp-2">
                  {ev.title}
                </span>
              </div>
              <span className="text-[10.5px] font-medium text-[#d4e2e6] tabular-nums shrink-0 mt-0.5">
                {formatEventTime(ev.startIso, ev.allDay)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
