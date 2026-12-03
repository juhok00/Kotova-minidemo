import { z } from 'zod';
import type { RequestDetail } from '@/features/change-requests';
import type { RankingResult } from '@/features/matching';
import { withReturnPath } from '@/shared/navigation';

export function requestDetailPath(requestId: string): string {
  return `/tyonjohto/pyynnot/${encodeURIComponent(requestId)}`;
}

/**
 * Where a successful assignment lands: the request's own page with a confirmation. The previous
 * cleaner's id travels along, because after the RPC the booking no longer says who it was.
 */
export function assignedPath(
  requestId: string,
  previousWorkerId: string | null,
  options: { override?: boolean; returnPath?: string | null } = {},
): string {
  const previous = previousWorkerId ? `&aiempi=${encodeURIComponent(previousWorkerId)}` : '';
  const override = options.override ? '&poikkeus=1' : '';
  return withReturnPath(
    `${requestDetailPath(requestId)}?maaratty=1${previous}${override}`,
    options.returnPath ?? null,
  );
}

/** Where a successful rejection lands: the request's own page with a confirmation. */
export function rejectedPath(requestId: string, returnPath: string | null = null): string {
  return withReturnPath(`${requestDetailPath(requestId)}?hylatty=1`, returnPath);
}

/** Where a successful proposal or skip approval lands (`?ehdotettu=1`, `?valiin=1`). */
export function decidedPath(
  requestId: string,
  outcome: 'ehdotettu' | 'valiin',
  returnPath: string | null = null,
): string {
  return withReturnPath(`${requestDetailPath(requestId)}?${outcome}=1`, returnPath);
}

/** Where a failed assignment lands: the request's own page with an error code (`?virhe=`). */
export function failedPath(
  requestId: string,
  code: string,
  returnPath: string | null = null,
): string {
  return withReturnPath(
    `${requestDetailPath(requestId)}?virhe=${encodeURIComponent(code)}`,
    returnPath,
  );
}

/** Outcomes the assign action can report back to the detail page (`?virhe=<code>`). */
export const ASSIGN_MESSAGES = {
  conflict: 'Siivooja ehdittiin varata toiseen työhön. Ehdokkaat on päivitetty.',
  not_eligible: 'Siivooja ei enää täytä kaikkia ehtoja. Ehdokkaat on päivitetty.',
  request_not_open: 'Pyyntö on jo käsitelty.',
  booking_not_open: 'Siivous on jo alkanut tai varaus on peruttu.',
  not_found: 'Pyyntöä tai siivoojaa ei löytynyt.',
  reason_required: 'Kirjoita perustelu.',
  not_overridable: 'Siivoojaa ei voi enää määrätä poikkeuksena. Ehdokkaat on päivitetty.',
  requested_time_passed: 'Pyydetty aika on jo mennyt.',
  invalid_slots: 'Valitse 1 - 3 aikaa listasta. Vapaat ajat on päivitetty.',
  wrong_kind: 'Tätä toimintoa ei voi käyttää tälle pyynnölle.',
  unknown: 'Määräys epäonnistui. Yritä uudelleen.',
} as const;

/** Finnish message for an assign outcome code (from the RPC or the action). */
export function assignErrorMessage(code: string | null | undefined): string {
  switch (code) {
    case 'conflict':
    case 'not_eligible':
    case 'request_not_open':
    case 'booking_not_open':
    case 'reason_required':
    case 'not_overridable':
    case 'requested_time_passed':
    case 'invalid_slots':
    case 'wrong_kind':
      return ASSIGN_MESSAGES[code];
    case 'request_not_found':
    case 'worker_not_found':
    case 'invalid':
      return ASSIGN_MESSAGES.not_found;
    default:
      return ASSIGN_MESSAGES.unknown;
  }
}

export const ASSIGN_BLOCK_REASONS = {
  handled: 'Pyyntö on jo käsitelty',
  awaitingCustomer: 'Odottaa asiakkaan valintaa',
  started: 'Siivous on jo alkanut',
  cancelled: 'Varaus on peruttu',
  requestedTimePassed: 'Pyydetty aika on jo mennyt',
} as const;

/**
 * Why the supervisor cannot assign a cleaner for this request now, or null when they can.
 * Mirrors the checks in assign_shift; started bookings are a stretch goal, never assignable here.
 */
export function assignBlockReason(
  detail: Pick<RequestDetail, 'status' | 'booking'> & { requestedStart?: Date | null },
  now: Date,
): string | null {
  if (detail.status === 'awaiting_customer') return ASSIGN_BLOCK_REASONS.awaitingCustomer;
  if (detail.status !== 'new') return ASSIGN_BLOCK_REASONS.handled;
  if (detail.booking.status === 'cancelled') return ASSIGN_BLOCK_REASONS.cancelled;
  if (detail.booking.range.start.getTime() <= now.getTime()) return ASSIGN_BLOCK_REASONS.started;
  if (detail.requestedStart && detail.requestedStart.getTime() <= now.getTime()) {
    return ASSIGN_BLOCK_REASONS.requestedTimePassed;
  }
  return null;
}

const assignInputSchema = z.object({ requestId: z.uuid(), workerId: z.uuid() });

/** Both ids as uuids, or null. The form only sends the worker id; the request id is bound. */
export function parseAssignInput(
  requestId: unknown,
  workerId: unknown,
): { requestId: string; workerId: string } | null {
  const parsed = assignInputSchema.safeParse({ requestId, workerId });
  return parsed.success ? parsed.data : null;
}

export const REASON_MAX_LENGTH = 1000;

const reasonSchema = z.string().trim().min(1).max(REASON_MAX_LENGTH);

/** The trimmed reason, or null when it is missing, blank or too long (same rule as the RPC). */
export function parseReason(value: unknown): string | null {
  const parsed = reasonSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * The override gate: the cleaner fits outright, or every one of their violations is one a
 * supervisor may override (extra hours, travel gap, outside usual hours).
 */
export function isOverridableWorker(ranking: RankingResult, workerId: string): boolean {
  return (
    isEligibleWorker(ranking, workerId) ||
    ranking.nearMatches.some((match) => match.workerId === workerId && match.canOverride)
  );
}

/** True when the booking stays with the same cleaner (compared by id, not name). */
export function isSameWorker(previousWorkerId: string | null, currentWorkerId: string | null) {
  return previousWorkerId !== null && previousWorkerId === currentWorkerId;
}

/** The server-side gate: only a cleaner who passes every hard constraint right now. */
export function isEligibleWorker(ranking: RankingResult, workerId: string): boolean {
  return ranking.eligible.some((candidate) => candidate.workerId === workerId);
}

/** The assign_shift RPC result: {"ok": true, ...} or {"ok": false, "error": <code>}. */
export function parseAssignResult(data: unknown): { ok: true } | { ok: false; error: string } {
  if (typeof data === 'object' && data !== null && 'ok' in data) {
    if (data.ok === true) return { ok: true };
    if ('error' in data && typeof data.error === 'string') return { ok: false, error: data.error };
  }
  return { ok: false, error: 'unknown' };
}
