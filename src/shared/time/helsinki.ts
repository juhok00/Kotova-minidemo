import { TZDate } from '@date-fns/tz';
import { addDays, addWeeks, getISODay, startOfISOWeek } from 'date-fns';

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
