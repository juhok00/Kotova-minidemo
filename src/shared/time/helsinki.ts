import { TZDate } from '@date-fns/tz';
import { addDays, addWeeks, getISODay, getISOWeek, startOfISOWeek } from 'date-fns';

/** Every date and time in the demo is shown and reasoned about in this zone. */
export const HELSINKI_TZ = 'Europe/Helsinki';

function inHelsinki(date: Date): TZDate {
  return new TZDate(date.getTime(), HELSINKI_TZ);
}

function toPlainDate(date: Date): Date {
  return new Date(date.getTime());
}

/** Parses 'HH:mm' or 'HH:mm:ss' (the Postgres `time` format) into hours and minutes. */
function parseClock(clock: string): { hours: number; minutes: number } {
  const [hours, minutes] = clock.split(':').map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) {
    throw new Error(`Invalid clock time: ${clock}`);
  }
  return { hours, minutes };
}

/**
 * The instant at the given Helsinki wall-clock time on the same Helsinki calendar day as `day`.
 * Built from local fields, so it stays correct in the weeks the clocks change.
 * '24:00' gives midnight at the end of that day.
 */
export function helsinkiLocal(day: Date, clock: string): Date {
  const local = inHelsinki(day);
  const { hours, minutes } = parseClock(clock);
  return toPlainDate(
    new TZDate(local.getFullYear(), local.getMonth(), local.getDate(), hours, minutes, HELSINKI_TZ),
  );
}

/** Moves by whole Helsinki calendar days, keeping the local wall-clock time. */
export function addHelsinkiDays(date: Date, days: number): Date {
  return toPlainDate(addDays(inHelsinki(date), days));
}

/** ISO weekday in Helsinki: 1 = Monday, 7 = Sunday. */
export function isoWeekdayInHelsinki(date: Date): number {
  return getISODay(inHelsinki(date));
}

/** The ISO week (Monday 00:00 to the next Monday 00:00, Helsinki) that contains `date`. */
export function isoWeekRangeInHelsinki(date: Date): { start: Date; end: Date } {
  const start = startOfISOWeek(inHelsinki(date));
  return { start: toPlainDate(start), end: toPlainDate(addWeeks(start, 1)) };
}

/** Finnish clock format, for example '9.45' or '13.00'. */
export function formatHelsinkiClock(date: Date): string {
  const local = inHelsinki(date);
  return `${local.getHours()}.${String(local.getMinutes()).padStart(2, '0')}`;
}

const FINNISH_WEEKDAYS = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'] as const;

/** Finnish date and time in Helsinki, for example 'ti 8.12.2026 klo 9.00'. */
export function formatHelsinkiDateTime(date: Date): string {
  const local = inHelsinki(date);
  const weekday = FINNISH_WEEKDAYS[local.getDay()];
  const day = `${local.getDate()}.${local.getMonth() + 1}.${local.getFullYear()}`;
  return `${weekday} ${day} klo ${formatHelsinkiClock(date)}`;
}

/** The Helsinki calendar date as 'yyyy-MM-dd', the value format of `<input type="date">`. */
export function helsinkiDateInput(date: Date): string {
  const local = inHelsinki(date);
  const month = String(local.getMonth() + 1).padStart(2, '0');
  const day = String(local.getDate()).padStart(2, '0');
  return `${local.getFullYear()}-${month}-${day}`;
}

/**
 * The instant for a Helsinki date ('yyyy-MM-dd') and wall-clock time ('HH:mm'), or null when the
 * date does not exist (for example 2026-02-30). Independent of the browser's or server's zone.
 */
export function helsinkiDateTimeFromInput(dateInput: string, clock: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateInput);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const { hours, minutes } = parseClock(clock);
  const local = new TZDate(year, month - 1, day, hours, minutes, HELSINKI_TZ);
  if (local.getFullYear() !== year || local.getMonth() !== month - 1 || local.getDate() !== day) {
    return null;
  }
  return toPlainDate(local);
}

/**
 * The Helsinki day named by a 'yyyy-MM-dd' URL value, as noon of that day (safely inside it on
 * DST days), or `fallback` when the value is missing or not a real date.
 */
export function helsinkiDayFromParam(value: unknown, fallback: Date): Date {
  if (typeof value !== 'string') return fallback;
  return helsinkiDateTimeFromInput(value, '12:00') ?? fallback;
}

const MINUTE_MS = 60_000;

/** Days, hours and minutes, for example '2 vrk 5 h', '17 h 30 min' or '45 min'. */
function formatSpan(ms: number): string {
  const totalMinutes = Math.floor(ms / MINUTE_MS);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return hours > 0 ? `${days} vrk ${hours} h` : `${days} vrk`;
  if (hours > 0) return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
  return `${minutes} min`;
}

/**
 * How far away a start is, in Finnish: 'alkaa 17 h 30 min kuluttua', 'alkaa alle minuutin
 * kuluttua' or, once started, 'alkoi 1 h 5 min sitten'.
 */
export function formatTimeUntil(target: Date, now: Date): string {
  const diff = target.getTime() - now.getTime();
  if (diff > 0) {
    return diff < MINUTE_MS ? 'alkaa alle minuutin kuluttua' : `alkaa ${formatSpan(diff)} kuluttua`;
  }
  return -diff < MINUTE_MS ? 'alkoi juuri' : `alkoi ${formatSpan(-diff)} sitten`;
}

/** ISO week number of the Helsinki day of `date`, for example 49. */
export function isoWeekNumberInHelsinki(date: Date): number {
  return getISOWeek(inHelsinki(date));
}
