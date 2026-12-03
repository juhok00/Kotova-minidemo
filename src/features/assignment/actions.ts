'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireRole } from '@/features/auth';
import { getBookingDetail } from '@/features/bookings';
import { getRequestDetail } from '@/features/change-requests';
import { QUALIFICATIONS, rankCandidates } from '@/features/matching';
import { RETURN_PARAM, safeReturnPath } from '@/shared/navigation';
import { createSupabaseServerClient } from '@/shared/supabase/server';
import { helsinkiDateInput } from '@/shared/time';
import { buildMatchRequest } from './context';
import { pickOfferedSlots, proposalOptions, proposeSlotsPayload } from './proposals';
import { getMatchingWorkers, getRegularVisitBookings } from './queries';
import {
  OVERLAP_KEPT_REASON,
  parseReassignInput,
  planReassignment,
  reassignErrorMessage,
} from './reassign';
import {
  assignBlockReason,
  assignedPath,
  assignErrorMessage,
  decidedPath,
  failedPath,
  isEligibleWorker,
  isOverridableWorker,
  parseAssignInput,
  parseAssignResult,
  parseReason,
  rejectedPath,
} from './rules';

/** The page the supervisor came from, sent back by the form; validated, never trusted. */
function returnPathFrom(formData: FormData): string | null {
  return safeReturnPath(formData.get(RETURN_PARAM));
}

/** Calls assign_shift and maps the outcome to `{ ok }` or an error code. */
async function callAssignShift(requestId: string, workerId: string, overrideReason?: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('assign_shift', {
    p_request_id: requestId,
    p_worker_id: workerId,
    ...(overrideReason ? { p_override_reason: overrideReason } : {}),
  });
  return error ? { ok: false as const, error: 'unknown' } : parseAssignResult(data);
}

/**
 * Assigns an eligible cleaner to the request through the assign_shift RPC. The ranking is redone
 * here on fresh data: the RPC only guarantees no double booking, the other hard constraints are
 * checked in TypeScript, so the server must not trust what the browser showed.
 */
export async function assignWorker(requestId: string, formData: FormData): Promise<void> {
  await requireRole('supervisor');

  const returnPath = returnPathFrom(formData);
  const input = parseAssignInput(requestId, formData.get('workerId'));
  if (!input) redirect(failedPath(requestId, 'invalid', returnPath));

  const detail = await getRequestDetail(input.requestId);
  if (!detail) redirect(failedPath(input.requestId, 'request_not_found', returnPath));
  if (detail.kind === 'skip') redirect(failedPath(input.requestId, 'wrong_kind', returnPath));

  const workers = await getMatchingWorkers();
  const ranking = rankCandidates(buildMatchRequest(detail, new Date()), workers);
  if (!isEligibleWorker(ranking, input.workerId)) {
    redirect(failedPath(input.requestId, 'not_eligible', returnPath));
  }

  const result = await callAssignShift(input.requestId, input.workerId);
  if (!result.ok) redirect(failedPath(input.requestId, result.error, returnPath));

  redirect(assignedPath(input.requestId, detail.currentWorker?.id ?? null, { returnPath }));
}

export type ReasonFormState = { error: string | null };

/**
 * Assigns a near-match whose violations may all be overridden, with the supervisor's reason.
 * The reason goes only to the audit log (assign_shift), never to the customer.
 */
export async function overrideAssign(
  requestId: string,
  _previous: ReasonFormState,
  formData: FormData,
): Promise<ReasonFormState> {
  await requireRole('supervisor');

  const input = parseAssignInput(requestId, formData.get('workerId'));
  if (!input) return { error: assignErrorMessage('invalid') };
  const reason = parseReason(formData.get('reason'));
  if (!reason) return { error: assignErrorMessage('reason_required') };

  const detail = await getRequestDetail(input.requestId);
  if (!detail) return { error: assignErrorMessage('request_not_found') };
  if (detail.kind === 'skip') return { error: assignErrorMessage('wrong_kind') };

  const workers = await getMatchingWorkers();
  const ranking = rankCandidates(buildMatchRequest(detail, new Date()), workers);
  if (!isOverridableWorker(ranking, input.workerId)) {
    return { error: assignErrorMessage('not_overridable') };
  }

  const result = await callAssignShift(input.requestId, input.workerId, reason);
  if (!result.ok) return { error: assignErrorMessage(result.error) };

  redirect(
    assignedPath(input.requestId, detail.currentWorker?.id ?? null, {
      override: true,
      returnPath: returnPathFrom(formData),
    }),
  );
}

/** Rejects an open request with a reason the customer sees (reject_request RPC). */
export async function rejectRequest(
  requestId: string,
  _previous: ReasonFormState,
  formData: FormData,
): Promise<ReasonFormState> {
  await requireRole('supervisor');

  const reason = parseReason(formData.get('reason'));
  if (!reason) return { error: assignErrorMessage('reason_required') };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('reject_request', {
    p_request_id: requestId,
    p_reason: reason,
  });
  const result = error ? { ok: false as const, error: 'unknown' } : parseAssignResult(data);
  if (!result.ok) return { error: assignErrorMessage(result.error) };

  redirect(rejectedPath(requestId, returnPathFrom(formData)));
}

/**
 * Offers 1 to 3 ticked times to the customer (propose_slots RPC). Both lists are computed again
 * on fresh data, and each ticked time keeps the cleaner it was computed for, so the customer's
 * pick can be assigned without re-ranking.
 */
export async function proposeSlots(requestId: string, formData: FormData): Promise<void> {
  await requireRole('supervisor');

  const returnPath = returnPathFrom(formData);
  const detail = await getRequestDetail(requestId);
  if (!detail) redirect(failedPath(requestId, 'request_not_found', returnPath));
  if (detail.kind === 'skip') redirect(failedPath(requestId, 'wrong_kind', returnPath));

  const now = new Date();
  if (assignBlockReason(detail, now)) {
    redirect(failedPath(requestId, 'request_not_open', returnPath));
  }

  const workers = await getMatchingWorkers();
  const options = proposalOptions(buildMatchRequest(detail, now), workers);
  const picked = pickOfferedSlots(options, formData.getAll('slot'));
  if (!picked.ok) redirect(failedPath(requestId, 'invalid_slots', returnPath));

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('propose_slots', {
    p_request_id: requestId,
    p_slots: proposeSlotsPayload(picked.slots),
  });
  const result = error ? { ok: false as const, error: 'unknown' } : parseAssignResult(data);
  if (!result.ok) redirect(failedPath(requestId, result.error, returnPath));

  redirect(decidedPath(requestId, 'ehdotettu', returnPath));
}

/** Approves skipping one regular visit: the booking and its shift are cancelled. */
export async function approveSkip(requestId: string, formData: FormData): Promise<void> {
  await requireRole('supervisor');

  const returnPath = returnPathFrom(formData);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('approve_skip', { p_request_id: requestId });
  const result = error ? { ok: false as const, error: 'unknown' } : parseAssignResult(data);
  if (!result.ok) redirect(failedPath(requestId, result.error, returnPath));

  redirect(decidedPath(requestId, 'valiin', returnPath));
}

export type ReassignState = {
  error: string | null;
  result: {
    workerName: string;
    moved: number;
    /** Visits that kept their cleaner: ISO start and the reason. */
    kept: { start: string; reason: string }[];
  } | null;
};

function idList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

/**
 * Hands the booking's regular visit to another cleaner from a date on. Each future visit is
 * checked with the matching logic first; only those the new cleaner can take are moved, in one
 * reassign_regular_visit call. The others keep their cleaner and are listed with the reason.
 */
export async function reassignRegularCleaner(
  bookingId: string,
  _previous: ReassignState,
  formData: FormData,
): Promise<ReassignState> {
  await requireRole('supervisor');
  const failure = (code: string): ReassignState => ({
    error: reassignErrorMessage(code),
    result: null,
  });

  const now = new Date();
  const input = parseReassignInput(
    formData.get('workerId'),
    formData.get('fromDate'),
    helsinkiDateInput(now),
  );
  if (!input.ok) return failure(input.error);

  const booking = await getBookingDetail(bookingId);
  if (!booking?.regularVisitId) return failure('not_regular');
  if (booking.regularCleaner?.workerId === input.workerId) return failure('same_worker');

  const [workers, visitBookings] = await Promise.all([
    getMatchingWorkers(),
    getRegularVisitBookings(booking.regularVisitId),
  ]);
  const worker = workers.find((candidate) => candidate.id === input.workerId);
  if (!worker) return failure('worker_not_found');

  const plan = planReassignment({
    bookings: visitBookings,
    site: {
      id: booking.site.id,
      area: booking.site.area,
      requiredQualifications: booking.site.requiredQualifications.filter(
        (q): q is (typeof QUALIFICATIONS)[number] =>
          (QUALIFICATIONS as readonly string[]).includes(q),
      ),
    },
    fromDate: input.fromDate,
    workerId: input.workerId,
    workers,
    now,
  });

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('reassign_regular_visit', {
    p_visit_id: booking.regularVisitId,
    p_worker_id: input.workerId,
    p_from: input.fromDate,
    p_booking_ids: plan.move,
  });
  const outcome = error ? { ok: false as const, error: 'unknown' } : parseAssignResult(data);
  if (!outcome.ok) return failure(outcome.error);

  const result = data as { moved?: unknown; kept?: unknown };
  const overlapped = new Set(idList(result.kept));
  const starts = new Map(visitBookings.map((visit) => [visit.id, visit.range.start]));
  const kept = [
    ...plan.keep.map((visit) => ({ start: visit.start, reason: visit.reason })),
    ...[...overlapped].map((id) => ({ start: starts.get(id) ?? now, reason: OVERLAP_KEPT_REASON })),
  ]
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .map((visit) => ({ start: visit.start.toISOString(), reason: visit.reason }));

  revalidatePath(`/tyonjohto/varaukset/${bookingId}`);
  return {
    error: null,
    result: { workerName: worker.name, moved: idList(result.moved).length, kept },
  };
}
