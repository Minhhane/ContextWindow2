import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Maximize2,
  Link2,
  Check,
  X,
} from 'lucide-react';
import { useDashboardStore } from '@/store/dashboardStore';
import { extractYouTubeIds } from '@/lib/format';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  nextVideo: () => void;
  previousVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (vol: number) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  getVideoData: () => { title?: string; author?: string; video_id?: string };
  loadVideoById: (id: string) => void;
  loadPlaylist: (opts: { listType: string; list: string }) => void;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          width?: string | number;
          height?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: () => void;
            onStateChange?: (e: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    document.head.appendChild(tag);
  });
  return ytApiPromise;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const YouTubeMusicCard: React.FC = () => {
  const youtubeUrl = useDashboardStore((s) => s.prefs.youtubeUrl);
  const youtubeVolume = useDashboardStore((s) => s.prefs.youtubeVolume);
  const updatePrefs = useDashboardStore((s) => s.updatePrefs);
  const ytExpanded = useDashboardStore((s) => s.ytExpanded);
  const setYtExpanded = useDashboardStore((s) => s.setYtExpanded);

  const playerRef = useRef<YTPlayerInstance | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);

  const [meta, setMeta] = useState<{ title: string; author: string; thumb: string | null }>({
    title: 'YouTube Music',
    author: 'Chưa phát',
    thumb: null,
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [editingUrl, setEditingUrl] = useState(false);
  const [draftUrl, setDraftUrl] = useState(youtubeUrl);
  const [pendingAutoplay, setPendingAutoplay] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);

  const { videoId, listId } = extractYouTubeIds(youtubeUrl);

  // Fetch metadata via public oEmbed (no key required)
  useEffect(() => {
    let cancelled = false;
    const fetchMeta = async () => {
      if (!videoId && !listId) return;
      try {
        const target = videoId
          ? `https://www.youtube.com/watch?v=${videoId}`
          : `https://www.youtube.com/playlist?list=${listId}`;
        const res = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(target)}&format=json`
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          title?: string;
          author_name?: string;
          thumbnail_url?: string;
        };
        if (!cancelled) {
          setMeta({
            title: data.title || 'YouTube Video',
            author: data.author_name || 'YouTube',
            thumb: data.thumbnail_url || (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null),
          });
        }
      } catch {
        if (!cancelled && videoId) {
          setMeta((prev) => ({
            ...prev,
            thumb: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          }));
        }
      }
    };
    void fetchMeta();
    return () => {
      cancelled = true;
    };
  }, [videoId, listId]);

  // Mount visible YouTube IFrame Player ONLY inside the expanded visible panel (never hidden!)
  useEffect(() => {
    if (!ytExpanded) {
      playerRef.current?.destroy();
      playerRef.current = null;
      setPlayerReady(false);
      return;
    }
    let cancelled = false;
    void loadYouTubeApi().then(() => {
      if (cancelled || !hostRef.current || !window.YT?.Player) return;
      hostRef.current.innerHTML = '';
      const mountEl = document.createElement('div');
      hostRef.current.appendChild(mountEl);

      const playerVars: Record<string, string | number> = {
        autoplay: pendingAutoplay ? 1 : 0,
        controls: 1,
        rel: 0,
        modestbranding: 1,
      };
      if (listId) {
        playerVars.listType = 'playlist';
        playerVars.list = listId;
      }

      playerRef.current = new window.YT.Player(mountEl, {
        width: '100%',
        height: '100%',
        videoId: videoId || undefined,
        playerVars,
        events: {
          onReady: () => {
            if (cancelled) return;
            setPlayerReady(true);
            playerRef.current?.setVolume(youtubeVolume);
            if (pendingAutoplay) {
              playerRef.current?.playVideo();
              setPendingAutoplay(false);
            }
          },
          onStateChange: (e) => {
            if (cancelled) return;
            // 1 = playing, 2 = paused, 0 = ended
            setIsPlaying(e.data === 1);
            const data = playerRef.current?.getVideoData?.();
            if (data?.title) {
              setMeta((prev) => ({
                title: data.title || prev.title,
                author: data.author || prev.author,
                thumb: data.video_id
                  ? `https://i.ytimg.com/vi/${data.video_id}/hqdefault.jpg`
                  : prev.thumb,
              }));
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
      playerRef.current?.destroy();
      playerRef.current = null;
      setPlayerReady(false);
    };
  }, [ytExpanded, videoId, listId]);

  // Poll playback time when player is mounted
  useEffect(() => {
    if (!ytExpanded || !playerReady) return;
    const id = window.setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      try {
        setCurrentTime(p.getCurrentTime() || 0);
        setDuration(p.getDuration() || 0);
      } catch {
        // ignore
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [ytExpanded, playerReady]);

  const togglePlay = () => {
    if (!ytExpanded) {
      setPendingAutoplay(true);
      setYtExpanded(true);
      return;
    }
    const p = playerRef.current;
    if (!p) return;
    if (isPlaying) {
      p.pauseVideo();
    } else {
      p.playVideo();
    }
  };

  const toggleMute = () => {
    const p = playerRef.current;
    if (p) {
      if (muted) p.unMute();
      else p.mute();
    }
    setMuted((m) => !m);
  };

  const handleSaveUrl = () => {
    const trimmed = draftUrl.trim();
    if (trimmed) {
      updatePrefs({ youtubeUrl: trimmed });
      setEditingUrl(false);
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <>
      <div className="glass-card p-[11px] flex flex-col gap-2">
        {/* Top Row: Thumbnail / YouTube Badge + Title + Actions */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setYtExpanded(!ytExpanded)}
            title={ytExpanded ? 'Thu gọn trình phát' : 'Mở trình phát YouTube'}
            className="relative w-[34px] h-[34px] rounded-full overflow-hidden shrink-0 border border-white/15 bg-[#1b2b34] flex items-center justify-center cursor-pointer group"
          >
            {meta.thumb ? (
              <img src={meta.thumb} alt={meta.title} className="w-full h-full object-cover" />
            ) : (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
                <rect x="2" y="5" width="20" height="14" rx="4" fill="#ff3e3e" />
                <path d="M10 9l5 3-5 3V9z" fill="#ffffff" />
              </svg>
            )}
            <span className="absolute -bottom-[1px] -right-[1px] w-[14px] h-[14px] rounded-full bg-[#ff3e3e] border border-[#0b2631] flex items-center justify-center">
              <span className="w-0 h-0 border-l-[4px] border-l-white border-y-[2.5px] border-y-transparent ml-[1px]" />
            </span>
          </button>

          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-semibold text-[#f2f6f7] truncate leading-tight">
              {meta.title}
            </div>
            <div className="text-[9.5px] text-[#a9bcc1] truncate mt-0.5">{meta.author}</div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDraftUrl(youtubeUrl);
                setEditingUrl((v) => !v);
              }}
              title="Dán link YouTube / playlist"
              className="p-1 rounded-md text-[#a9bcc1] hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <Link2 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setYtExpanded(!ytExpanded)}
              title="Mở rộng video"
              className="p-1 rounded-md text-[#a9bcc1] hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {editingUrl && (
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveUrl();
                if (e.key === 'Escape') setEditingUrl(false);
              }}
              placeholder="Dán link YouTube hoặc playlist..."
              className="flex-1 min-w-0 h-[24px] px-2 rounded-md bg-black/35 border border-white/15 text-[10px] text-white outline-none focus:border-[#b3e1ff]/60"
            />
            <button
              type="button"
              onClick={handleSaveUrl}
              className="h-[24px] px-1.5 rounded-md bg-[#a8eeb8]/25 text-[#a8eeb8] hover:bg-[#a8eeb8]/35 cursor-pointer"
              title="Lưu link"
            >
              <Check className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Progress Bar */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[8.5px] text-[#a9bcc1] tabular-nums">
            <span>{formatSec(currentTime)}</span>
            <span>{duration > 0 ? formatSec(duration) : 'YouTube'}</span>
          </div>
          <div
            className="h-[3px] w-full rounded-full bg-white/18 overflow-hidden cursor-pointer"
            onClick={(e) => {
              if (!playerRef.current || duration <= 0) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
              playerRef.current.seekTo(ratio * duration, true);
            }}
          >
            <div
              className="h-full rounded-full bg-white/85 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Transport Controls */}
        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={() => playerRef.current?.previousVideo?.()}
            className="text-[#c7d8dc] hover:text-white cursor-pointer"
            title="Bài trước"
          >
            <SkipBack className="w-[14px] h-[14px]" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            className="w-[32px] h-[32px] rounded-full bg-[#b7f2c4] text-[#113120] flex items-center justify-center shadow-[0_0_12px_rgba(168,238,184,0.3)] hover:scale-105 transition-transform cursor-pointer"
            title={isPlaying ? 'Tạm dừng' : 'Phát (mở trình phát YouTube)'}
          >
            {isPlaying ? (
              <Pause className="w-[14px] h-[14px] fill-current" />
            ) : (
              <Play className="w-[14px] h-[14px] fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => playerRef.current?.nextVideo?.()}
            className="text-[#c7d8dc] hover:text-white cursor-pointer"
            title="Bài tiếp"
          >
            <SkipForward className="w-[14px] h-[14px]" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="text-[#c7d8dc] hover:text-white cursor-pointer"
            title={muted ? 'Bật tiếng' : 'Tắt tiếng'}
          >
            {muted ? (
              <VolumeX className="w-[14px] h-[14px]" strokeWidth={1.7} />
            ) : (
              <Volume2 className="w-[14px] h-[14px]" strokeWidth={1.7} />
            )}
          </button>
        </div>
      </div>

      {/* Visible Expanded YouTube Player Overlay (non-hidden per YouTube ToS) */}
      {ytExpanded && (
        <div className="fixed bottom-5 right-5 z-50 w-[380px] max-w-[92vw] glass-card bg-[#0d1d26]/95 border border-white/20 p-3 shadow-[0_20px_60px_rgba(0,0,0,0.65)]">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-[#ff4d4d] shrink-0" />
              <span className="text-[11px] font-semibold text-white truncate">{meta.title}</span>
            </div>
            <button
              type="button"
              onClick={() => setYtExpanded(false)}
              className="p-1 rounded-md text-[#a9bcc1] hover:text-white hover:bg-white/10 cursor-pointer"
              title="Đóng trình phát"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="w-full aspect-video rounded-xl overflow-hidden bg-black border border-white/10">
            <div ref={hostRef} className="w-full h-full" />
          </div>
          <div className="flex items-center gap-2 mt-2">
            <Volume2 className="w-3.5 h-3.5 text-[#a9bcc1] shrink-0" />
            <input
              type="range"
              min={0}
              max={100}
              value={youtubeVolume}
              onChange={(e) => {
                const v = Number(e.target.value);
                updatePrefs({ youtubeVolume: v });
                playerRef.current?.setVolume(v);
              }}
              className="glass-range flex-1"
            />
            <span className="text-[10px] text-[#a9bcc1] tabular-nums w-7 text-right">
              {youtubeVolume}%
            </span>
          </div>
        </div>
      )}
    </>
  );
};
