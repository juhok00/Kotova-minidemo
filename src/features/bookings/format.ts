import { formatHours, TASK_LABELS, type Task, type TimeRange } from '@/features/matching';
import { formatHelsinkiClock, formatHelsinkiDateTime, helsinkiDateInput } from '@/shared/time';

const MINUTE_MS = 60_000;

/** For example '3 h' or '2,5 h'. */
export function formatDuration(minutes: number): string {
  return `${formatHours(minutes)} h`;
}

/** For example 'ti 8.12.2026 klo 9.00, kesto 3 h'. No dash range, by the project writing rule. */
export function formatBookingTime(range: TimeRange): string {
  const minutes = (range.end.getTime() - range.start.getTime()) / MINUTE_MS;
  return `${formatHelsinkiDateTime(range.start)}, kesto ${formatDuration(minutes)}`;
}

/** Finnish task names in the given order, for example 'Keittiösiivous, Perussiivous'. */
export function formatTasks(tasks: readonly Task[]): string {
  return tasks.map((task) => TASK_LABELS[task]).join(', ');
}

/** For example '2 h 30 min', '2 h' or '45 min'. */
export function formatDurationLong(minutes: number): string {
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

const WEEKDAYS = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'] as const;

/** 'ti 1.12.' for the Helsinki day of `date`. */
function shortHelsinkiDay(date: Date): string {
  const [year, month, day] = helsinkiDateInput(date).split('-').map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${weekday} ${day}.${month}.`;
}

/**
 * A time range with its length, for example '8.00 - 10.30 (2 h 30 min)'. When the range ends on
 * another Helsinki day, the end shows that day: '22.00 - ti 1.12. 2.00 (4 h)'.
 */
export function formatTimeRange(range: TimeRange): string {
  const minutes = (range.end.getTime() - range.start.getTime()) / MINUTE_MS;
  const sameDay = helsinkiDateInput(range.start) === helsinkiDateInput(range.end);
  const end = sameDay
    ? formatHelsinkiClock(range.end)
    : `${shortHelsinkiDay(range.end)} ${formatHelsinkiClock(range.end)}`;
  return `${formatHelsinkiClock(range.start)} - ${end} (${formatDurationLong(minutes)})`;
}

/** 'ke 2.12.2026' for the Helsinki day of `date`. */
export function formatHelsinkiDate(date: Date): string {
  return formatHelsinkiDateTime(date).split(' klo ')[0];
}
