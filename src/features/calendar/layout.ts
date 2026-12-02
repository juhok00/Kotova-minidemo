import type { TimeRange } from '@/features/matching';
import {
  addHelsinkiDays,
  helsinkiDateInput,
  helsinkiDateTimeFromInput,
  helsinkiLocal,
  isoWeekRangeInHelsinki,
} from '@/shared/time';

/** The hours the calendar shows, Helsinki wall clock. */
export const CALENDAR_START = '07:00';
export const CALENDAR_END = '22:00';
export const CALENDAR_HOURS = 15;

export type CalendarTone = 'shift' | 'request' | 'nofit' | 'reserve';

export type CalendarItem = {
  id: string;
  tone: CalendarTone;
  range: TimeRange;
  title: string;
  subtitle: string;
  /** Lines for the hover card. */
  details: string[];
  /** Where a click goes; null for reserve slots. */
  href: string | null;
  workerId: string | null;
};

export type PlacedItem = CalendarItem & {
  topPercent: number;
  heightPercent: number;
  leftPercent: number;
  widthPercent: number;
};

/** The seven days Monday to Sunday (Helsinki midnight) of the ISO week containing `day`. */
export function weekDays(day: Date): Date[] {
  const monday = isoWeekRangeInHelsinki(day).start;
  return Array.from({ length: 7 }, (_, index) => addHelsinkiDays(monday, index));
}

/** First day of the month of a 'yyyy-MM' value, or of `fallback`'s month when invalid. */
export function monthStart(value: unknown, fallback: Date): Date {
  if (typeof value === 'string' && /^\d{4}-\d{2}$/.test(value)) {
    const first = helsinkiDateTimeFromInput(`${value}-01`, '00:00');
    if (first) return first;
  }
  return helsinkiLocal(addHelsinkiDays(fallback, 1 - dayOfMonth(fallback)), '00:00');
}

function dayOfMonth(date: Date): number {
  return Number(helsinkiDateInput(date).slice(8, 10));
}

/** 'yyyy-MM' of a date in Helsinki. */
export function monthParam(date: Date): string {
  return helsinkiDateInput(date).slice(0, 7);
}

/** The first day of the next (or previous, with -1) month. */
export function shiftMonth(first: Date, months: 1 | -1): Date {
  const [year, month] = monthParam(first).split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const value = `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}`;
  return monthStart(value, first);
}

/** The Mondays of every ISO week that has at least one day in the month of `first`. */
export function monthWeeks(first: Date): Date[] {
  const month = monthParam(first);
  const weeks: Date[] = [];
  let monday = weekDays(first)[0];
  while (weekDays(monday).some((day) => monthParam(day) === month)) {
    weeks.push(monday);
    monday = addHelsinkiDays(monday, 7);
  }
  return weeks;
}

function dayWindow(day: Date): TimeRange {
  return { start: helsinkiLocal(day, CALENDAR_START), end: helsinkiLocal(day, CALENDAR_END) };
}

/** True when the item overlaps the calendar hours of `day`. */
export function isOnDay(item: CalendarItem, day: Date): boolean {
  const window = dayWindow(day);
  return item.range.start < window.end && item.range.end > window.start;
}

/**
 * Positions the items of one day in the 07:00 to 22:00 window: clipped to it, and items that
 * overlap share the width side by side (each cluster of overlapping items gets as many lanes as
 * it needs). Touching items (one ends when the next starts) do not overlap. Reserve slots are a
 * full-width background band and never take a lane, so they do not squeeze the shifts.
 */
export function layoutDay(items: readonly CalendarItem[], day: Date): PlacedItem[] {
  const window = dayWindow(day);
  const total = window.end.getTime() - window.start.getTime();
  const position = (item: CalendarItem) => {
    const start = Math.max(item.range.start.getTime(), window.start.getTime());
    const end = Math.min(item.range.end.getTime(), window.end.getTime());
    return {
      topPercent: ((start - window.start.getTime()) / total) * 100,
      heightPercent: ((end - start) / total) * 100,
    };
  };
  const background: PlacedItem[] = items
    .filter((item) => item.tone === 'reserve' && isOnDay(item, day))
    .map((item) => ({ ...item, ...position(item), leftPercent: 0, widthPercent: 100 }));
  const onDay = items
    .filter((item) => item.tone !== 'reserve' && isOnDay(item, day))
    .sort(
      (a, b) =>
        a.range.start.getTime() - b.range.start.getTime() ||
        b.range.end.getTime() - a.range.end.getTime(),
    );

  const placed: PlacedItem[] = [];
  let cluster: { item: CalendarItem; lane: number }[] = [];
  let clusterEnd = 0;
  let laneEnds: number[] = [];

  const flush = () => {
    const lanes = Math.max(1, laneEnds.length);
    for (const { item, lane } of cluster) {
      placed.push({
        ...item,
        ...position(item),
        leftPercent: (lane / lanes) * 100,
        widthPercent: 100 / lanes,
      });
    }
    cluster = [];
    laneEnds = [];
    clusterEnd = 0;
  };

  for (const item of onDay) {
    const start = item.range.start.getTime();
    if (cluster.length > 0 && start >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(0);
    }
    laneEnds[lane] = item.range.end.getTime();
    cluster.push({ item, lane });
    clusterEnd = Math.max(clusterEnd, item.range.end.getTime());
  }
  flush();
  return [...background, ...placed];
}

export type DayCounts = { shifts: number; requests: number; noFit: number };

/** Small counts for a month cell. */
export function dayCounts(items: readonly CalendarItem[], day: Date): DayCounts {
  const onDay = items.filter((item) => isOnDay(item, day));
  return {
    shifts: onDay.filter((item) => item.tone === 'shift').length,
    requests: onDay.filter((item) => item.tone === 'request' || item.tone === 'nofit').length,
    noFit: onDay.filter((item) => item.tone === 'nofit').length,
  };
}
