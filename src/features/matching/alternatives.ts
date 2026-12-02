import { addHelsinkiDays, helsinkiLocal } from '@/shared/time';

import { MINUTE_MS } from './ranges';
import { rankCandidates } from './rank';
import type { AlternativeSlot, MatchRequest, WorkerData } from './types';

export const ALTERNATIVE_SLOT_COUNT = 3;
export const ALTERNATIVE_DAYS_EITHER_SIDE = 3;
export const ALTERNATIVE_STEP_MINUTES = 30;
export const ALTERNATIVE_DAY_START = '07:00';
export const ALTERNATIVE_DAY_END = '21:00';
export const ALTERNATIVE_MIN_LEAD_MINUTES = 120;

/** Every grid start on the days around the requested start where the whole slot fits the day. */
function candidateStarts(request: MatchRequest): Date[] {
  const durationMs = request.range.end.getTime() - request.range.start.getTime();
  const earliest = request.now.getTime() + ALTERNATIVE_MIN_LEAD_MINUTES * MINUTE_MS;
  const starts: Date[] = [];
  for (
    let offset = -ALTERNATIVE_DAYS_EITHER_SIDE;
    offset <= ALTERNATIVE_DAYS_EITHER_SIDE;
    offset++
  ) {
    const day = addHelsinkiDays(request.range.start, offset);
    const dayEnd = helsinkiLocal(day, ALTERNATIVE_DAY_END).getTime();
    let start = helsinkiLocal(day, ALTERNATIVE_DAY_START).getTime();
    for (; start + durationMs <= dayEnd; start += ALTERNATIVE_STEP_MINUTES * MINUTE_MS) {
      if (start >= earliest && start !== request.range.start.getTime()) {
        starts.push(new Date(start));
      }
    }
  }
  return starts;
}

/**
 * The nearest slots (same duration) where at least one cleaner passes every hard constraint,
 * for the "nobody fits" case. Nearest to the requested start first, the earlier one on a tie.
 */
export function findAlternativeSlots(
  request: MatchRequest,
  workers: readonly WorkerData[],
): AlternativeSlot[] {
  const durationMs = request.range.end.getTime() - request.range.start.getTime();
  const target = request.range.start.getTime();
  const ordered = candidateStarts(request).sort(
    (a, b) =>
      Math.abs(a.getTime() - target) - Math.abs(b.getTime() - target) || a.getTime() - b.getTime(),
  );

  const slots: AlternativeSlot[] = [];
  for (const start of ordered) {
    const end = new Date(start.getTime() + durationMs);
    const { eligible } = rankCandidates({ ...request, range: { start, end } }, workers);
    if (eligible.length > 0) {
      slots.push({ start, end, bestWorkerId: eligible[0].workerId });
      if (slots.length === ALTERNATIVE_SLOT_COUNT) break;
    }
  }
  return slots;
}
