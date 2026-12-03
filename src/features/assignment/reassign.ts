import {
  computeUrgency,
  rankCandidates,
  type MatchRequest,
  type Task,
  type TimeRange,
  type WorkerData,
} from '@/features/matching';
import { helsinkiDateInput } from '@/shared/time';

/** A booking generated from the regular visit being reassigned. */
export type VisitBooking = {
  id: string;
  range: TimeRange;
  tasks: readonly Task[];
  status: 'scheduled' | 'cancelled';
};

export type KeptVisit = { bookingId: string; start: Date; reason: string };
export type ReassignmentPlan = { move: string[]; keep: KeptVisit[] };

/**
 * Which of a regular visit's bookings the new cleaner can take from `fromDate` ('YYYY-MM-DD',
 * Helsinki) on: those where they pass every hard constraint move; the others keep their current
 * cleaner, with the first problem as the reason. Started, cancelled and earlier bookings are in
 * neither list.
 */
export function planReassignment(input: {
  bookings: readonly VisitBooking[];
  site: MatchRequest['site'];
  fromDate: string;
  workerId: string;
  workers: readonly WorkerData[];
  now: Date;
}): ReassignmentPlan {
  const worker = input.workers.filter((candidate) => candidate.id === input.workerId);
  const plan: ReassignmentPlan = { move: [], keep: [] };
  const upcoming = input.bookings
    .filter(
      (booking) =>
        booking.status === 'scheduled' &&
        booking.range.start.getTime() > input.now.getTime() &&
        helsinkiDateInput(booking.range.start) >= input.fromDate,
    )
    .sort((a, b) => a.range.start.getTime() - b.range.start.getTime());

  for (const booking of upcoming) {
    const request: MatchRequest = {
      bookingId: booking.id,
      site: input.site,
      range: booking.range,
      tasks: booking.tasks,
      currentWorkerId: null,
      urgency: computeUrgency(booking.range.start, null, input.now),
      now: input.now,
    };
    const ranking = rankCandidates(request, worker);
    if (ranking.eligible.length > 0) {
      plan.move.push(booking.id);
    } else {
      const reason = ranking.nearMatches[0]?.violations[0]?.text ?? 'Siivoojaa ei löytynyt';
      plan.keep.push({ bookingId: booking.id, start: booking.range.start, reason });
    }
  }
  return plan;
}

export const REASSIGN_MESSAGES = {
  invalid: 'Valitse uusi siivooja ja päivä.',
  invalid_date: 'Päivä ei voi olla menneisyydessä.',
  same_worker: 'Siivooja on jo tämän käynnin vakiosiivooja.',
  not_regular: 'Varaus ei ole vakiokäynti.',
  not_found: 'Siivoojaa tai vakiokäyntiä ei löytynyt.',
  nothing_movable:
    'Uusi siivooja ei sovi yhteenkään tulevaan käyntiin, joten vakiosiivooja pysyy ennallaan.',
  unknown: 'Vaihto epäonnistui. Yritä uudelleen.',
} as const;

/** Finnish message for a reassign outcome code (from the RPC or the action). */
export function reassignErrorMessage(code: string): string {
  switch (code) {
    case 'invalid':
    case 'invalid_date':
    case 'same_worker':
    case 'nothing_movable':
    case 'not_regular':
      return REASSIGN_MESSAGES[code];
    case 'visit_not_found':
    case 'worker_not_found':
      return REASSIGN_MESSAGES.not_found;
    default:
      return REASSIGN_MESSAGES.unknown;
  }
}

/** The reason shown for a visit the database kept because the new shift would overlap. */
export const OVERLAP_KEPT_REASON = 'Päällekkäinen vuoro';

/**
 * The form's cleaner id and from-date ('YYYY-MM-DD'), or an error code. `today` is the Helsinki
 * date as 'YYYY-MM-DD'; the date may not be before it (same rule as the RPC).
 */
export function parseReassignInput(
  workerId: unknown,
  fromDate: unknown,
  today: string,
):
  | { ok: true; workerId: string; fromDate: string }
  | { ok: false; error: 'invalid' | 'invalid_date' } {
  if (typeof workerId !== 'string' || !/^[0-9a-f-]{36}$/i.test(workerId)) {
    return { ok: false, error: 'invalid' };
  }
  if (typeof fromDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    return { ok: false, error: 'invalid' };
  }
  const parsed = new Date(`${fromDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== fromDate) {
    return { ok: false, error: 'invalid' };
  }
  if (fromDate < today) return { ok: false, error: 'invalid_date' };
  return { ok: true, workerId, fromDate };
}
