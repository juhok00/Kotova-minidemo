import {
  findAlternativeSlots,
  findWorkerSlots,
  type MatchRequest,
  type WorkerData,
} from '@/features/matching';

/** One time the supervisor can offer, with the cleaner it was computed for. */
export type SlotOption = {
  start: Date;
  end: Date;
  workerId: string;
  workerName: string;
  /** True when the cleaner is the site's regular cleaner and the slot comes from their list. */
  isRegular: boolean;
};

export type ProposalOptions = { regular: SlotOption[]; others: SlotOption[] };

export const MAX_PROPOSED_SLOTS = 3;

/**
 * The two lists on the request page: the regular cleaner's nearest free times (empty with no
 * regular cleaner), then the general alternatives without the starts already in the first list.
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
  const regular = regularId ? findWorkerSlots(request, workers, regularId).map(option(true)) : [];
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
