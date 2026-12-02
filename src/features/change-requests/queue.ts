import { compareQueueItems, computeUrgency } from '@/features/matching';
import { isOpenStatus } from './rules';
import type { SupervisorQueueItem } from './types';

/** The earlier of the booking's start and the requested start: what urgency is measured from. */
export function affectedStartOf(bookingStart: Date, requestedStart: Date | null): Date {
  return requestedStart && requestedStart.getTime() < bookingStart.getTime()
    ? requestedStart
    : bookingStart;
}

export type QueueRequest = Omit<SupervisorQueueItem, 'urgency' | 'affectedStart'>;

/**
 * The supervisor's queue: open requests only, urgency computed now (not the value stored at
 * creation), most urgent tier first and then the earliest affected start.
 */
export function buildQueue(requests: readonly QueueRequest[], now: Date): SupervisorQueueItem[] {
  return requests
    .filter((request) => isOpenStatus(request.status))
    .map((request) => {
      const original = request.bookingRange.start;
      return {
        ...request,
        urgency: computeUrgency(original, request.requestedStart, now),
        affectedStart: affectedStartOf(original, request.requestedStart),
      };
    })
    .sort(compareQueueItems);
}
