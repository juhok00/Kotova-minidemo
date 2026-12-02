import { isoWeekRangeInHelsinki } from '@/shared/time';

import { overlapMinutes } from './ranges';
import type { MatchRequest, WorkerData } from './types';

/** Simplified Työaikalaki limit: total working time at most 48 h, applied per ISO week. */
export const HARD_WEEKLY_CAP_MINUTES = 48 * 60;

/**
 * Minutes the worker already has in the ISO week (Helsinki) of the new start, without the new
 * range. Shifts are clipped to the week, so a shift crossing Sunday midnight counts only its part
 * inside the week. The booking's own shift is left out: assign_shift cancels it.
 */
export function weekMinutesBefore(request: MatchRequest, worker: WorkerData): number {
  const week = isoWeekRangeInHelsinki(request.range.start);
  return worker.shifts
    .filter((shift) => shift.bookingId !== request.bookingId)
    .reduce((sum, shift) => sum + overlapMinutes(shift.range, week), 0);
}

export type HoursCheck = { overContract: boolean; overWeeklyCap: boolean };

/**
 * Over contract hours is fine inside a reserve slot (the cleaner volunteered for extra work).
 * The 48 h cap applies to everyone. Equal to a limit is not over it.
 */
export function checkHours(
  totalMinutes: number,
  contractMinutes: number,
  inReserve: boolean,
): HoursCheck {
  return {
    overContract: totalMinutes > contractMinutes && !inReserve,
    overWeeklyCap: totalMinutes > HARD_WEEKLY_CAP_MINUTES,
  };
}
