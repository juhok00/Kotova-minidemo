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

/** Grid starts ordered nearest to the requested start first, the earlier one on a tie. */
function orderedStarts(request: MatchRequest): Date[] {
  const target = request.range.start.getTime();
  return candidateStarts(request).sort(
    (a, b) =>
      Math.abs(a.getTime() - target) - Math.abs(b.getTime() - target) || a.getTime() - b.getTime(),
  );
}

/**
 * The nearest slots (same duration) where `pickWorker` finds a cleaner among those who pass
 * every hard constraint. Shared by the two searches below.
 */
function nearestSlots(
  request: MatchRequest,
  workers: readonly WorkerData[],
  pickWorker: (eligibleIds: readonly string[]) => string | null,
): AlternativeSlot[] {
  const durationMs = request.range.end.getTime() - request.range.start.getTime();
  const slots: AlternativeSlot[] = [];
  for (const start of orderedStarts(request)) {
    const end = new Date(start.getTime() + durationMs);
    const { eligible } = rankCandidates({ ...request, range: { start, end } }, workers);
    const workerId = pickWorker(eligible.map((candidate) => candidate.workerId));
    if (workerId) {
      slots.push({ start, end, bestWorkerId: workerId });
      if (slots.length === ALTERNATIVE_SLOT_COUNT) break;
    }
  }
  return slots;
}

/**
 * The nearest slots (same duration) where at least one cleaner passes every hard constraint,
 * for the "nobody fits" case. Nearest to the requested start first, the earlier one on a tie.
 */
export function findAlternativeSlots(
  request: MatchRequest,
  workers: readonly WorkerData[],
): AlternativeSlot[] {
  return nearestSlots(request, workers, (eligibleIds) => eligibleIds[0] ?? null);
}

/**
 * The same search for one cleaner (the regular cleaner's free times): only slots where that
 * cleaner passes every hard constraint, each with `bestWorkerId` = that cleaner. Empty when the
 * cleaner is not in `workers`.
 */
export function findWorkerSlots(
  request: MatchRequest,
  workers: readonly WorkerData[],
  workerId: string,
): AlternativeSlot[] {
  const worker = workers.filter((candidate) => candidate.id === workerId);
  if (worker.length === 0) return [];
  return nearestSlots(request, worker, (eligibleIds) =>
    eligibleIds.includes(workerId) ? workerId : null,
  );
}
