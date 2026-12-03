'use server';

import { redirect } from 'next/navigation';
import { requireRole } from '@/features/auth';
import { getRequestDetail } from '@/features/change-requests';
import { rankCandidates } from '@/features/matching';
import { RETURN_PARAM, safeReturnPath } from '@/shared/navigation';
import { createSupabaseServerClient } from '@/shared/supabase/server';
import { buildMatchRequest } from './context';
import { getMatchingWorkers } from './queries';
import {
  assignedPath,
  assignErrorMessage,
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
