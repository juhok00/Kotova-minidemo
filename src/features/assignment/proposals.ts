import {
  findAlternativeSlots,
  findWorkerSlots,
  type MatchRequest,
  type TimeRange,
  type WorkerData,
} from '@/features/matching';
import { helsinkiDateInput } from '@/shared/time';

/** One time the supervisor can offer, with the cleaner it was computed for. */
export type SlotOption = {
  start: Date;
  end: Date;
  workerId: string;
  workerName: string;
  /** True when the cleaner is the site's regular cleaner and the slot comes from their list. */
  isRegular: boolean;
  /**
   * True when the regular cleaner already has another visit in the same area that day, ending
   * or starting within SAME_AREA_GAP_MINUTES of this slot: no extra travel (backlog point 5).
   */
  sameArea?: boolean;
};

export type ProposalOptions = { regular: SlotOption[]; others: SlotOption[] };

export const MAX_PROPOSED_SLOTS = 3;
export const SAME_AREA_GAP_MINUTES = 60;

const MINUTE_MS = 60_000;

/**
 * True when the worker has another active shift in the request site's area on the same Helsinki
 * day that ends 0 to 60 min before the slot starts, or starts 0 to 60 min after it ends.
 */
export function isNextToSameAreaShift(
  slot: TimeRange,
  worker: Pick<WorkerData, 'shifts'>,
  request: Pick<MatchRequest, 'bookingId' | 'site'>,
): boolean {
  const day = helsinkiDateInput(slot.start);
  const maxGap = SAME_AREA_GAP_MINUTES * MINUTE_MS;
  return worker.shifts.some((shift) => {
    if (shift.bookingId === request.bookingId || shift.area !== request.site.area) return false;
    if (helsinkiDateInput(shift.range.start) !== day) return false;
    const before = slot.start.getTime() - shift.range.end.getTime();
    const after = shift.range.start.getTime() - slot.end.getTime();
    return (before >= 0 && before <= maxGap) || (after >= 0 && after <= maxGap);
  });
}

/**
 * The two lists on the request page: the regular cleaner's nearest free times (empty with no
 * regular cleaner; times next to their other visit in the same area first), then the general
 * alternatives without the starts already in the first list.
 */
export function proposalOptions(
  request: MatchRequest,
  workers: readonly WorkerData[],
): ProposalOptions {
  const names = new Map(workers.map((worker) => [worker.id, worker.name]));
  const option =
    (isRegular: boolean) => (slot: { start: Date; end: Date; bestWorkerId: string }) => ({
      start: slot.start,
      end: slot.end,
      workerId: slot.bestWorkerId,
      workerName: names.get(slot.bestWorkerId) ?? '',
      isRegular,
    });

  const regularId = request.regularCleaner?.workerId ?? null;
  const regularWorker = workers.find((worker) => worker.id === regularId);
  const regular = regularWorker
    ? findWorkerSlots(request, workers, regularWorker.id)
        .map(option(true))
        .map((slot) => ({ ...slot, sameArea: isNextToSameAreaShift(slot, regularWorker, request) }))
        // Stable sort: same-area times move up, each group keeps the nearest-first order.
        .sort((a, b) => Number(b.sameArea) - Number(a.sameArea))
    : [];
  const taken = new Set(regular.map((slot) => slot.start.getTime()));
  const others = findAlternativeSlots(request, workers)
    .filter((slot) => !taken.has(slot.start.getTime()))
    .map(option(false));
  return { regular, others };
}

/** The value a slot's checkbox sends: its start as an ISO string. */
export function slotValue(slot: Pick<SlotOption, 'start'>): string {
  return slot.start.toISOString();
}

/**
 * The ticked slots, validated against the options computed on fresh data: 1 to 3 distinct
 * starts, each still offered. The browser's list is never trusted.
 */
export function pickOfferedSlots(
  options: ProposalOptions,
  ticked: readonly unknown[],
): { ok: true; slots: SlotOption[] } | { ok: false } {
  const values = ticked.filter((value): value is string => typeof value === 'string');
  if (values.length !== ticked.length) return { ok: false };
  if (values.length < 1 || values.length > MAX_PROPOSED_SLOTS) return { ok: false };
  if (new Set(values).size !== values.length) return { ok: false };

  const byValue = new Map(
    [...options.regular, ...options.others].map((slot) => [slotValue(slot), slot]),
  );
  const slots: SlotOption[] = [];
  for (const value of values) {
    const slot = byValue.get(value);
    if (!slot) return { ok: false };
    slots.push(slot);
  }
  slots.sort((a, b) => a.start.getTime() - b.start.getTime());
  return { ok: true, slots };
}

/** The propose_slots RPC argument. */
export function proposeSlotsPayload(slots: readonly SlotOption[]) {
  return slots.map((slot) => ({
    start: slot.start.toISOString(),
    end: slot.end.toISOString(),
    worker_id: slot.workerId,
    is_regular: slot.isRegular,
  }));
}
