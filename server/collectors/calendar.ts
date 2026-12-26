import ical from 'node-ical';
import type { CalendarEvent, CalendarSnapshot, DashboardAlert, LocalScheduleItem } from '../../shared/types.js';
import { getEnvSecret, loadSchedule } from '../config.js';

function expandLocalItems(items: LocalScheduleItem[], rangeStart: Date, rangeEnd: Date): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  const cursor = new Date(rangeStart);
  cursor.setHours(0, 0, 0, 0);

  while (cursor <= rangeEnd) {
    const dow = cursor.getDay();
    const yyyy = cursor.getFullYear();
    const mm = String(cursor.getMonth() + 1).padStart(2, '0');
    const dd = String(cursor.getDate()).padStart(2, '0');
    const dateKey = `${yyyy}-${mm}-${dd}`;

    for (const item of items) {
      if (!item.enabled) continue;
      const matchesRepeat = item.repeatDays?.length > 0 && item.repeatDays.includes(dow);
      const matchesDate = (!item.repeatDays || item.repeatDays.length === 0) && item.date === dateKey;
      if (!matchesRepeat && !matchesDate) continue;

      const [hhStr, minStr] = (item.time || '09:00').split(':');
      const start = new Date(cursor);
      start.setHours(Number(hhStr) || 0, Number(minStr) || 0, 0, 0);

      out.push({
        id: `local-${item.id}-${dateKey}`,
        localId: item.id,
        title: item.title,
        startIso: start.toISOString(),
        source: 'local',
        sceneId: item.sceneId ?? null,
        description: item.description,
        repeatDays: item.repeatDays,
        timeHHMM: item.time,
      });
    }

    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

export class CalendarCollector {
  private lastIcalEvents: CalendarEvent[] = [];
  private lastIcalStatus: CalendarSnapshot['icalStatus'] = 'unconfigured';
  private lastIcalError: string | undefined;
  private alertedOccurrenceIds = new Set<string>();

  async collect(forceIcal = true): Promise<{ snapshot: CalendarSnapshot; newAlerts: DashboardAlert[] }> {
    const now = new Date();
    const rangeStart = new Date(now);
    rangeStart.setDate(rangeStart.getDate() - 45);
    const rangeEnd = new Date(now);
    rangeEnd.setDate(rangeEnd.getDate() + 60);

    const localItems = loadSchedule();
    const localEvents = expandLocalItems(localItems, rangeStart, rangeEnd);

    const icalUrl = getEnvSecret('GOOGLE_CALENDAR_ICAL_URL');
    const icalConfigured = Boolean(icalUrl);

    if (!icalConfigured) {
      this.lastIcalEvents = [];
      this.lastIcalStatus = 'unconfigured';
      this.lastIcalError = undefined;
    } else if (forceIcal) {
      try {
        const res = await fetch(icalUrl, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const icsText = await res.text();
        const parsed = ical.parseICS(icsText);
        const collected: CalendarEvent[] = [];

        for (const [, comp] of Object.entries(parsed)) {
          if (!comp || comp.type !== 'VEVENT') continue;
          const ev = comp as {
            type: 'VEVENT';
            uid?: string;
            summary?: string;
            datetype?: string;
            start?: Date;
            end?: Date;
            description?: string;
            location?: string;
            rrule?: { between: (start: Date, end: Date, inc?: boolean) => Date[] };
          };
          const summary = ev.summary || 'Sự kiện';
          const isAllDay = ev.datetype === 'date';

          if (ev.rrule) {
            const dates = ev.rrule.between(rangeStart, rangeEnd, true);
            for (const dt of dates.slice(0, 120)) {
              collected.push({
                id: `ical-${ev.uid}-${dt.toISOString()}`,
                title: summary,
                startIso: dt.toISOString(),
                allDay: isAllDay,
                source: 'ical',
                description: ev.description || undefined,
                location: ev.location || undefined,
              });
            }
          } else if (ev.start) {
            const start = new Date(ev.start);
            if (start >= rangeStart && start <= rangeEnd) {
              collected.push({
                id: `ical-${ev.uid}-${start.toISOString()}`,
                title: summary,
                startIso: start.toISOString(),
                endIso: ev.end ? new Date(ev.end).toISOString() : undefined,
                allDay: isAllDay,
                source: 'ical',
                description: ev.description || undefined,
                location: ev.location || undefined,
              });
            }
          }
        }

        this.lastIcalEvents = collected;
        this.lastIcalStatus = 'ok';
        this.lastIcalError = undefined;
      } catch (err) {
        this.lastIcalStatus = 'error';
        this.lastIcalError = err instanceof Error ? err.message : 'Lỗi tải iCal';
      }
    }

    const allEvents = [...localEvents, ...this.lastIcalEvents].sort(
      (a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime()
    );

    const nowMs = now.getTime();
    const upcoming = allEvents
      .filter((e) => !e.allDay && new Date(e.startIso).getTime() >= nowMs - 5 * 60_000)
      .slice(0, 3);

    // Emit notification for events starting within next 10 minutes (deduplicated)
    const newAlerts: DashboardAlert[] = [];
    for (const ev of allEvents) {
      if (ev.allDay) continue;
      const diffMs = new Date(ev.startIso).getTime() - nowMs;
      if (diffMs >= 0 && diffMs <= 10 * 60_000) {
        if (!this.alertedOccurrenceIds.has(ev.id)) {
          this.alertedOccurrenceIds.add(ev.id);
          const minsLeft = Math.max(1, Math.ceil(diffMs / 60_000));
          newAlerts.push({
            id: `cal-alert-${ev.id}`,
            kind: 'calendar',
            severity: 'info',
            title: `Sắp tới: ${ev.title}`,
            body: `Bắt đầu sau khoảng ${minsLeft} phút`,
            createdAt: new Date().toISOString(),
            read: false,
          });
        }
      }
    }

    // Keep dedupe set bounded
    if (this.alertedOccurrenceIds.size > 500) {
      const keep = Array.from(this.alertedOccurrenceIds).slice(-250);
      this.alertedOccurrenceIds = new Set(keep);
    }

    return {
      snapshot: {
        events: allEvents,
        upcoming,
        localItems,
        icalConfigured,
        icalStatus: this.lastIcalStatus,
        icalError: this.lastIcalError,
        icalEventCount: this.lastIcalEvents.length,
      },
      newAlerts,
    };
  }
}
