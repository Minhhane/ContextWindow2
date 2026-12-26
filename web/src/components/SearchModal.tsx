import React, { useEffect, useState } from 'react';
import { Search, X, ArrowRight, PlayCircle } from 'lucide-react';
import { SCENE_META } from '@shared/types';
import { useDashboardStore, type PageId } from '@/store/dashboardStore';
import { apiRequest } from '@/lib/api';

const PAGE_LINKS: Array<{ id: PageId; label: string; keywords: string }> = [
  { id: 'home', label: 'Trang chủ (Home)', keywords: 'home dashboard chinh' },
  { id: 'pc', label: 'Thông số PC & Biểu đồ', keywords: 'pc cpu gpu ram ssd hdd nhiet do' },
  { id: 'usage', label: 'AI Usage Monitor', keywords: 'usage antigravity gemini claude openrouter deepseek openai anthropic' },
  { id: 'calendar', label: 'Lịch & Sự kiện', keywords: 'lich calendar schedule su kien' },
  { id: 'rooms', label: 'Phòng (Demo)', keywords: 'phong den quat may loc dieu hoa' },
  { id: 'scenes', label: 'Cảnh (Scenes)', keywords: 'canh scene lam viec choi game xem phim di ngu' },
  { id: 'network', label: 'Mạng (Network)', keywords: 'mang network wifi ip lan' },
  { id: 'buttons', label: 'Nút bấm nhanh', keywords: 'nut bam button macro' },
  { id: 'tablet', label: 'Tablet & Màn hình chờ', keywords: 'tablet fullscreen screensaver' },
  { id: 'settings', label: 'Cài đặt (Settings)', keywords: 'cai dat settings key vi tri ical lhm' },
];

interface YtSearchResult {
  videoId: string;
  title: string;
  channel: string;
  thumb: string;
}

export const SearchModal: React.FC = () => {
  const open = useDashboardStore((s) => s.searchOpen);
  const setOpen = useDashboardStore((s) => s.setSearchOpen);
  const setActivePage = useDashboardStore((s) => s.setActivePage);
  const updatePrefs = useDashboardStore((s) => s.updatePrefs);
  const setYtExpanded = useDashboardStore((s) => s.setYtExpanded);
  const hasYtKey = useDashboardStore((s) => s.topics.config.data?.hasYoutubeApiKey ?? false);
  const calendarData = useDashboardStore((s) => s.topics.calendar.data);
  const calendarEvents = calendarData?.events ?? [];

  const [query, setQuery] = useState('');
  const [ytResults, setYtResults] = useState<YtSearchResult[]>([]);
  const [ytLoading, setYtLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setYtResults([]);
    }
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();

  const matchingPages = PAGE_LINKS.filter(
    (p) => !q || p.label.toLowerCase().includes(q) || p.keywords.includes(q)
  );
  const matchingScenes = SCENE_META.filter(
    (s) => !q || s.label.toLowerCase().includes(q)
  );
  const matchingEvents = q
    ? calendarEvents.filter((e) => e.title.toLowerCase().includes(q)).slice(0, 4)
    : [];

  const searchYouTube = async () => {
    if (!query.trim()) return;
    setYtLoading(true);
    try {
      const res = await apiRequest<{ items: YtSearchResult[] }>(
        `/api/youtube/search?q=${encodeURIComponent(query.trim())}`
      );
      setYtResults(res.items || []);
    } catch {
      setYtResults([]);
    } finally {
      setYtLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 backdrop-blur-sm pt-16 p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-[460px] max-w-full rounded-[22px] border border-white/15 p-4 shadow-2xl flex flex-col gap-3 max-h-[75vh]"
        style={{
          background: 'linear-gradient(160deg, rgba(19, 39, 49, 0.97) 0%, rgba(11, 21, 28, 0.98) 100%)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-3 h-[40px] rounded-xl bg-white/8 border border-white/12">
          <Search className="w-4 h-4 text-[#a9bcc1] shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false);
              if (e.key === 'Enter' && hasYtKey) void searchYouTube();
            }}
            placeholder={
              hasYtKey
                ? 'Tìm trang, cảnh, sự kiện hoặc Enter để tìm YouTube...'
                : 'Tìm nhanh trang, cảnh, sự kiện...'
            }
            className="flex-1 bg-transparent text-[12.5px] text-white outline-none placeholder:text-[#a9bcc1]/70"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-[#a9bcc1] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto thin-scroll flex flex-col gap-3 pr-1">
          {matchingPages.length > 0 && (
            <div>
              <div className="text-[10px] font-semibold text-[#a9bcc1] uppercase mb-1.5 px-1">
                Trang
              </div>
              <div className="flex flex-col gap-1">
                {matchingPages.slice(0, 6).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setActivePage(p.id);
                      setOpen(false);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 hover:bg-white/12 text-[11.5px] text-white cursor-pointer"
                  >
                    <span>{p.label}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#a9bcc1]" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingScenes.length > 0 && (
            <div>
              <div className="text-[10px] font-semibold text-[#a9bcc1] uppercase mb-1.5 px-1">
                Cảnh nhanh
              </div>
              <div className="flex flex-wrap gap-1.5">
                {matchingScenes.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      void apiRequest('/api/devices/scene', {
                        method: 'POST',
                        auth: true,
                        body: JSON.stringify({ sceneId: s.id }),
                      }).catch(() => {});
                      if (s.id === 'movie') setYtExpanded(true);
                      setOpen(false);
                    }}
                    className="glass-btn px-3 py-1.5 text-[11px] text-[#e3ecee] cursor-pointer"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingEvents.length > 0 && (
            <div>
              <div className="text-[10px] font-semibold text-[#a9bcc1] uppercase mb-1.5 px-1">
                Sự kiện lịch
              </div>
              <div className="flex flex-col gap-1">
                {matchingEvents.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => {
                      setActivePage('calendar');
                      setOpen(false);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 hover:bg-white/12 text-[11.5px] text-white cursor-pointer"
                  >
                    <span className="truncate">{e.title}</span>
                    <span className="text-[10px] text-[#a9bcc1] tabular-nums shrink-0 ml-2">
                      {new Date(e.startIso).toLocaleDateString('vi-VN')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {hasYtKey && q && (
            <div>
              <div className="flex items-center justify-between mb-1.5 px-1">
                <span className="text-[10px] font-semibold text-[#a9bcc1] uppercase">YouTube</span>
                <button
                  type="button"
                  onClick={() => void searchYouTube()}
                  className="text-[10px] text-[#b3e1ff] hover:underline cursor-pointer"
                >
                  {ytLoading ? 'Đang tìm...' : 'Tìm trên YouTube'}
                </button>
              </div>
              <div className="flex flex-col gap-1.5">
                {ytResults.map((r) => (
                  <button
                    key={r.videoId}
                    type="button"
                    onClick={() => {
                      updatePrefs({ youtubeUrl: `https://www.youtube.com/watch?v=${r.videoId}` });
                      setYtExpanded(true);
                      setOpen(false);
                    }}
                    className="flex items-center gap-2.5 p-2 rounded-xl bg-white/5 hover:bg-white/12 text-left cursor-pointer"
                  >
                    <img src={r.thumb} alt="" className="w-12 h-8 rounded object-cover shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-medium text-white truncate">{r.title}</div>
                      <div className="text-[9.5px] text-[#a9bcc1] truncate">{r.channel}</div>
                    </div>
                    <PlayCircle className="w-4 h-4 text-[#a8eeb8] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
