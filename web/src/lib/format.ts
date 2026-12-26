export function formatRelativeMinutes(iso: string | undefined, nowMs = Date.now()): string {
  if (!iso) return 'chưa rõ';
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'vừa xong';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} phút trước`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} giờ trước`;
  const d = Math.floor(h / 24);
  return `${d} ngày trước`;
}

export function formatResetCountdown(iso: string | undefined, nowMs = Date.now()): string | null {
  if (!iso) return null;
  const target = new Date(iso).getTime();
  if (!Number.isFinite(target)) return null;
  const diffMs = target - nowMs;
  if (diffMs <= 0) return 'Resetting soon';
  const totalMin = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMin / (60 * 24));
  const hours = Math.floor((totalMin % (60 * 24)) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `Resets in ${days}d ${hours}h`;
  if (hours > 0) return `Resets in ${hours}h ${mins}m`;
  if (mins > 0) return `Resets in ${mins}m`;
  return 'Resets in <1m';
}

export function formatVietnameseGreeting(date: Date): string {
  const h = date.getHours();
  if (h < 5) return 'Chào buổi tối';
  if (h < 12) return 'Chào buổi sáng';
  if (h < 14) return 'Chào buổi trưa';
  if (h < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

export function formatVietnameseDate(date: Date): string {
  const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  const wd = days[date.getDay()];
  return `${wd}, ${date.getDate()} tháng ${date.getMonth() + 1}`;
}

export function formatClockHHMM(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatUptime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '--';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function formatRate(kbps: number): string {
  if (!Number.isFinite(kbps) || kbps < 0) return '--';
  if (kbps >= 1024) return `${(kbps / 1024).toFixed(2)} MB/s`;
  if (kbps >= 10) return `${Math.round(kbps)} KB/s`;
  return `${kbps.toFixed(1)} KB/s`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 GB';
  const gb = bytes / (1024 ** 3);
  if (gb >= 1000) return `${(gb / 1024).toFixed(2)} TB`;
  return `${gb.toFixed(0)} GB`;
}

export function usageColor(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return 'rgba(169, 188, 193, 0.45)';
  if (pct > 50) return '#68b865';
  if (pct >= 20) return '#ffe2a4';
  return '#e89a9a';
}

export function usageHomeColor(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return 'rgba(169, 188, 193, 0.45)';
  if (pct > 50) return '#a8eeb8';
  if (pct >= 20) return '#ffe2a4';
  return '#e89a9a';
}

export function extractYouTubeIds(urlOrId: string): { videoId: string | null; listId: string | null } {
  const trimmed = urlOrId.trim();
  if (!trimmed) return { videoId: null, listId: null };
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return { videoId: trimmed, listId: null };
  }
  try {
    const u = new URL(trimmed);
    const listId = u.searchParams.get('list');
    if (u.hostname.includes('youtu.be')) {
      const v = u.pathname.replace(/^\//, '').split('/')[0];
      return { videoId: v || null, listId };
    }
    if (u.searchParams.get('v')) {
      return { videoId: u.searchParams.get('v'), listId };
    }
    const embedMatch = u.pathname.match(/\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})/);
    if (embedMatch) {
      return { videoId: embedMatch[1], listId };
    }
    return { videoId: null, listId };
  } catch {
    return { videoId: null, listId: null };
  }
}

export function formatEventTime(iso: string, allDay?: boolean): string {
  if (allDay) return 'Cả ngày';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
