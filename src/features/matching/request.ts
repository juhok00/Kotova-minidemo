import type { Task, TimeRange } from './types';

export type BookingForRequest = { range: TimeRange; tasks: readonly Task[] };

export type ChangeRequestFields = {
  requestedStart: Date | null;
  requestedDurationMinutes: number | null;
  requestedTasks: readonly Task[] | null;
};

const MINUTE_MS = 60_000;

/**
 * The booking's range after the change. Same rule as the assign_shift RPC: the requested start
 * or the booking start, for the requested duration or the booking's current duration.
 */
export function resolveRequestedRange(
  booking: BookingForRequest,
  request: ChangeRequestFields,
): TimeRange {
  const start = request.requestedStart ?? booking.range.start;
  const durationMs =
    request.requestedDurationMinutes !== null
      ? request.requestedDurationMinutes * MINUTE_MS
      : booking.range.end.getTime() - booking.range.start.getTime();
  return { start, end: new Date(start.getTime() + durationMs) };
}

/** The booking's tasks after the change: the requested list replaces the old one. */
export function resolveRequestedTasks(
  booking: BookingForRequest,
  request: ChangeRequestFields,
): readonly Task[] {
  return request.requestedTasks ?? booking.tasks;
}
