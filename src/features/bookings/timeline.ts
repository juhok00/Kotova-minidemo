import { formatHours, type TimeRange } from '@/features/matching';
import { formatHelsinkiClock, helsinkiLocal } from '@/shared/time';

/** The visible part of a day, Helsinki wall clock. Seeded work runs from 07:00 to about 22:15. */
export const TIMELINE_START = '06:00';
export const TIMELINE_END = '23:00';

export type TimelineItem =
  | { kind: 'shift'; range: TimeRange; bookingId: string; siteName: string }
  | { kind: 'reserve'; range: TimeRange }
  | { kind: 'absence'; range: TimeRange; reason: string };

export type TimelineRow = { workerId: string; name: string; items: TimelineItem[] };

export type PositionedItem = TimelineItem & { leftPercent: number; widthPercent: number };

/** The window for the Helsinki day containing `day`. Built from wall clock, so DST is right. */
export function timelineWindow(day: Date): TimeRange {
  return { start: helsinkiLocal(day, TIMELINE_START), end: helsinkiLocal(day, TIMELINE_END) };
}

/** Where a range sits in the window, in percent, clipped to it; null when fully outside. */
export function positionInWindow(
  range: TimeRange,
  window: TimeRange,
): { leftPercent: number; widthPercent: number } | null {
  const windowStart = window.start.getTime();
  const total = window.end.getTime() - windowStart;
  const start = Math.max(range.start.getTime(), windowStart);
  const end = Math.min(range.end.getTime(), window.end.getTime());
  if (end <= start) return null;
  return {
    leftPercent: ((start - windowStart) / total) * 100,
    widthPercent: ((end - start) / total) * 100,
  };
}

/** Items positioned on the day's window; items outside it are dropped. */
export function timelineLayout(items: readonly TimelineItem[], day: Date): PositionedItem[] {
  const window = timelineWindow(day);
  return items.flatMap((item) => {
    const position = positionInWindow(item.range, window);
    return position ? [{ ...item, ...position }] : [];
  });
}

/** Clock start and length, for example 'klo 9.00, 3 h'. Uses the full range, not the clipped one. */
export function formatClockAndLength(range: TimeRange): string {
  const minutes = (range.end.getTime() - range.start.getTime()) / 60_000;
  return `klo ${formatHelsinkiClock(range.start)}, ${formatHours(minutes)} h`;
}

/** The text a block shows (and screen readers read). */
export function timelineItemLabel(item: TimelineItem): string {
  switch (item.kind) {
    case 'shift':
      return `${item.siteName}, ${formatClockAndLength(item.range)}`;
    case 'reserve':
      return `Reservissä, ${formatClockAndLength(item.range)}`;
    case 'absence':
      return item.reason.trim() ? `Poissa: ${item.reason.trim()}` : 'Poissa';
  }
}
