import React, { useMemo, useState } from 'react';
import { ChevronUp, ChevronDown, Plus, Trash2, Pencil, X, Check } from 'lucide-react';
import { SCENE_META, type LocalScheduleItem, type SceneId } from '@shared/types';
import { useDashboardStore } from '@/store/dashboardStore';
import { apiRequest } from '@/lib/api';
import { formatEventTime, isSameDay, toDateKey } from '@/lib/format';

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WEEKDAYS_FULL = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function buildMonthGrid(year: number, month: number): Array<{ date: Date; inMonth: boolean }> {
  const firstOfMonth = new Date(year, month, 1);
  const startDow = firstOfMonth.getDay(); // 0 = Sun
  const cells: Array<{ date: Date; inMonth: boolean }> = [];
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(year, month, 1 - startDow + i);
    cells.push({ date: d, inMonth: d.getMonth() === month });
  }
  return cells;
}

export const CalendarPage: React.FC = () => {
  const calendarEnv = useDashboardStore((s) => s.topics.calendar);
  const calendar = calendarEnv.data;

  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState(today);
  const [listMode, setListMode] = useState<'day' | 'week'>('day');

  // Lightweight inline editor for schedule.json
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('09:00');
  const [date, setDate] = useState(toDateKey(today));
  const [repeatDays, setRepeatDays] = useState<number[]>([]);
  const [sceneId, setSceneId] = useState<SceneId | ''>('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of calendar?.events ?? []) {
      const d = new Date(ev.startIso);
      if (Number.isNaN(d.getTime())) continue;
      const key = toDateKey(d);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [calendar?.events]);

  const visibleEvents = useMemo(() => {
    const all = calendar?.events ?? [];
    if (listMode === 'day') {
      return all
        .filter((ev) => isSameDay(new Date(ev.startIso), selectedDate))
        .sort((a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime());
    }
    const start = new Date(selectedDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return all
      .filter((ev) => {
        const t = new Date(ev.startIso).getTime();
        return t >= start.getTime() && t < end.getTime();
      })
      .sort((a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime());
  }, [calendar?.events, selectedDate, listMode]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const openNewEditor = () => {
    setEditingId(null);
    setTitle('');
    setTime('09:00');
    setDate(toDateKey(selectedDate));
    setRepeatDays([]);
    setSceneId('');
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditItem = (item: LocalScheduleItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setTime(item.time);
    setDate(item.date || toDateKey(selectedDate));
    setRepeatDays(item.repeatDays || []);
    setSceneId(item.sceneId || '');
    setFormError(null);
    setEditorOpen(true);
  };

  const toggleRepeatDay = (dow: number) => {
    setRepeatDays((prev) =>
      prev.includes(dow) ? prev.filter((d) => d !== dow) : [...prev, dow].sort()
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Vui lòng nhập tiêu đề sự kiện');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        title: title.trim(),
        time,
        date: repeatDays.length === 0 ? date : undefined,
        repeatDays,
        sceneId: sceneId || null,
        enabled: true,
      };
      if (editingId) {
        await apiRequest(`/api/schedule/${editingId}`, {
          method: 'PUT',
          auth: true,
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/schedule', {
          method: 'POST',
          auth: true,
          body: JSON.stringify(payload),
        });
      }
      setEditorOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không lưu được lịch');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/schedule/${id}`, { method: 'DELETE', auth: true });
    } catch {
      // ignore
    }
  };

  const monthTitle = `Tháng ${viewMonth + 1}, ${viewYear}`;
  const isCurrentMonthView =
    viewYear === today.getFullYear() && viewMonth === today.getMonth();

  return (
    <div className="h-full w-full grid grid-cols-1 md:grid-cols-[1.08fr_0.92fr] gap-3.5 overflow-hidden">
      {/* Left: Simple Monthly Calendar modeled directly on calendar.png */}
      <div className="rounded-[20px] border border-white/12 bg-[#232629]/88 backdrop-blur-xl p-5 flex flex-col justify-between shadow-[0_14px_34px_rgba(0,0,0,0.3)]">
        {/* Header: Month + Year & Up/Down chevrons */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[17px] font-medium text-[#f2f6f7] tracking-[-0.01em] tabular-nums">
              {monthTitle}
            </h2>
            {!isCurrentMonthView && (
              <button
                type="button"
                onClick={() => {
                  setViewYear(today.getFullYear());
                  setViewMonth(today.getMonth());
                  setSelectedDate(today);
                }}
                className="px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/18 text-[10px] text-[#b3e1ff] cursor-pointer"
              >
                Hôm nay
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              title="Tháng trước"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#d2d7da] hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <ChevronUp className="w-4 h-4" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              title="Tháng sau"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#d2d7da] hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" strokeWidth={1.8} />
            </button>
          </div>
        </div>

        {/* Weekday headers */}
        <div className="grid grid-cols-7 text-center mb-2">
          {WEEKDAYS.map((wd) => (
            <div key={wd} className="text-[11.5px] font-semibold text-[#e6e9ec] py-1">
              {wd}
            </div>
          ))}
        </div>

        {/* 6x7 day grid */}
        <div className="grid grid-cols-7 gap-y-1 flex-1 items-center">
          {cells.map(({ date: d, inMonth }, idx) => {
            const isToday = isSameDay(d, today);
            const isSelected = isSameDay(d, selectedDate);
            const count = eventsByDay.get(toDateKey(d)) ?? 0;

            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setSelectedDate(d);
                  if (!inMonth) {
                    setViewYear(d.getFullYear());
                    setViewMonth(d.getMonth());
                  }
                }}
                className="relative h-[50px] flex items-center justify-center cursor-pointer group"
              >
                <div
                  className={`w-[42px] h-[42px] flex flex-col items-center justify-center tabular-nums text-[14px] transition-all ${
                    isToday
                      ? 'bg-[#0078d4] text-white font-semibold border border-[#0078d4] shadow-[inset_0_0_0_2px_#232629]'
                      : isSelected
                        ? 'border border-[#b3e1ff]/75 bg-white/10 text-white font-medium'
                        : inMonth
                          ? 'text-[#f2f6f7] hover:bg-white/10'
                          : 'text-[#6e7377] hover:bg-white/6'
                  }`}
                >
                  <span>{d.getDate()}</span>
                  {count > 0 && (
                    <span
                      className={`mt-[2px] w-[4px] h-[4px] rounded-full ${
                        isToday ? 'bg-white' : 'bg-[#a8eeb8]'
                      }`}
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-white/8 flex items-center justify-between text-[10px] text-[#9eb2b7]">
          <span>
            {calendar?.icalConfigured
              ? calendar.icalStatus === 'ok'
                ? `Google Calendar: Đã đồng bộ (${calendar.icalEventCount})`
                : `Google Calendar: ${calendar.icalError || 'Lỗi'}`
              : 'Google Calendar: Chưa cấu hình iCal'}
          </span>
          <span className="tabular-nums">
            {calendar?.localItems.length ?? 0} lịch cục bộ
          </span>
        </div>
      </div>

      {/* Right: Simple Selected Day / Week Events Panel */}
      <div className="glass-card p-4 flex flex-col min-h-0 overflow-hidden">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-white truncate">
              {listMode === 'day'
                ? `${WEEKDAYS[selectedDate.getDay()]}, ${selectedDate.getDate()}/${selectedDate.getMonth() + 1}/${selectedDate.getFullYear()}`
                : '7 ngày tới'}
            </div>
            <div className="text-[10px] text-[#a9bcc1] mt-0.5 tabular-nums">
              {visibleEvents.length} sự kiện
            </div>
          </div>

          <button
            type="button"
            onClick={openNewEditor}
            className="glass-btn px-2.5 py-1.5 text-[10.5px] font-medium text-[#a8eeb8] border-[#a8eeb8]/30 bg-[#a8eeb8]/10 hover:bg-[#a8eeb8]/20 flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm
          </button>
        </div>

        {/* Simple Toggle: Ngày chọn / Tuần */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/22 border border-white/8 mb-3">
          <button
            type="button"
            onClick={() => setListMode('day')}
            className={`py-1.5 rounded-lg text-[10.5px] font-medium cursor-pointer ${
              listMode === 'day' ? 'bg-white/20 text-white' : 'text-[#a9bcc1] hover:text-white'
            }`}
          >
            Ngày chọn
          </button>
          <button
            type="button"
            onClick={() => setListMode('week')}
            className={`py-1.5 rounded-lg text-[10.5px] font-medium cursor-pointer ${
              listMode === 'week' ? 'bg-white/20 text-white' : 'text-[#a9bcc1] hover:text-white'
            }`}
          >
            Tuần
          </button>
        </div>

        {/* Add / Edit Form */}
        {editorOpen && (
          <form
            onSubmit={(e) => void handleSave(e)}
            className="mb-3 p-3 rounded-xl bg-black/30 border border-white/15 flex flex-col gap-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-white">
                {editingId ? 'Sửa sự kiện' : 'Thêm sự kiện mới'}
              </span>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="text-[#a9bcc1] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Tiêu đề..."
              className="h-[30px] px-2.5 rounded-lg bg-white/8 border border-white/12 text-[11px] text-white outline-none focus:border-[#b3e1ff]/60"
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="h-[30px] px-2 rounded-lg bg-white/8 border border-white/12 text-[11px] text-white outline-none tabular-nums"
              />
              {repeatDays.length === 0 ? (
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-[30px] px-2 rounded-lg bg-white/8 border border-white/12 text-[11px] text-white outline-none tabular-nums"
                />
              ) : (
                <div className="h-[30px] px-2 rounded-lg bg-white/5 border border-white/10 text-[10px] text-[#a9bcc1] flex items-center">
                  Lặp theo thứ
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              {WEEKDAYS_FULL.map((label, dow) => {
                const active = repeatDays.includes(dow);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleRepeatDay(dow)}
                    className={`w-7 h-6 rounded-md text-[9.5px] font-medium cursor-pointer ${
                      active
                        ? 'bg-[#0078d4] text-white'
                        : 'bg-white/8 text-[#a9bcc1] hover:bg-white/14'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <select
              value={sceneId}
              onChange={(e) => setSceneId(e.target.value as SceneId | '')}
              className="h-[28px] px-2 rounded-lg bg-[#162731] border border-white/12 text-[10.5px] text-white outline-none"
            >
              <option value="">Không kèm cảnh (scene)</option>
              {SCENE_META.map((s) => (
                <option key={s.id} value={s.id}>
                  Cảnh: {s.label}
                </option>
              ))}
            </select>

            {formError && <div className="text-[10px] text-[#e89a9a]">{formError}</div>}

            <button
              type="submit"
              disabled={saving}
              className="h-[30px] rounded-lg bg-[#a8eeb8]/25 hover:bg-[#a8eeb8]/35 border border-[#a8eeb8]/40 text-[11px] font-semibold text-[#d7ffe0] flex items-center justify-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </form>
        )}

        {/* Events List */}
        <div className="flex-1 overflow-y-auto thin-scroll flex flex-col gap-2 pr-0.5">
          {visibleEvents.length === 0 ? (
            <div className="py-8 text-center text-[11px] text-[#a9bcc1]">
              Không có sự kiện nào trong {listMode === 'day' ? 'ngày này' : 'tuần này'}.
            </div>
          ) : (
            visibleEvents.map((ev) => {
              const localItem =
                ev.source === 'local' && ev.localId
                  ? calendar?.localItems.find((i) => i.id === ev.localId)
                  : undefined;

              return (
                <div
                  key={ev.id}
                  className="p-2.5 rounded-xl bg-white/6 border border-white/10 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          ev.source === 'ical' ? 'bg-[#b3e1ff]' : 'bg-[#a8eeb8]'
                        }`}
                      />
                      <span className="text-[11.5px] font-medium text-white truncate">
                        {ev.title}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#a9bcc1] mt-1 tabular-nums flex items-center gap-2">
                      <span>
                        {listMode === 'week'
                          ? `${new Date(ev.startIso).getDate()}/${new Date(ev.startIso).getMonth() + 1} · `
                          : ''}
                        {formatEventTime(ev.startIso, ev.allDay)}
                      </span>
                      <span className="text-[9px] uppercase px-1.5 py-[0.5px] rounded bg-white/8">
                        {ev.source === 'ical' ? 'Google' : 'Cục bộ'}
                      </span>
                      {ev.sceneId && (
                        <span className="text-[9px] text-[#ffe2a4]">
                          {SCENE_META.find((s) => s.id === ev.sceneId)?.label}
                        </span>
                      )}
                    </div>
                  </div>

                  {localItem && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditItem(localItem)}
                        className="p-1 rounded-md text-[#a9bcc1] hover:text-white hover:bg-white/10 cursor-pointer"
                        title="Sửa"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(localItem.id)}
                        className="p-1 rounded-md text-[#a9bcc1] hover:text-[#e89a9a] hover:bg-white/10 cursor-pointer"
                        title="Xoá"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
