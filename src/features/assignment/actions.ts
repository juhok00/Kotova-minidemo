'use server';

import { redirect } from 'next/navigation';
import { requireRole } from '@/features/auth';
import { getRequestDetail } from '@/features/change-requests';
import { rankCandidates } from '@/features/matching';
import { createSupabaseServerClient } from '@/shared/supabase/server';
import { buildMatchRequest } from './context';
import { getMatchingWorkers } from './queries';
import {
  isEligibleWorker,
  parseAssignInput,
  parseAssignResult,
  assignedPath,
  requestDetailPath,
} from './rules';

function failurePath(requestId: string, code: string): string {
  return `${requestDetailPath(requestId)}?virhe=${encodeURIComponent(code)}`;
}

/**
 * Assigns an eligible cleaner to the request through the assign_shift RPC. The ranking is redone
 * here on fresh data: the RPC only guarantees no double booking, the other hard constraints are
 * checked in TypeScript, so the server must not trust what the browser showed.
 */
export async function assignWorker(requestId: string, formData: FormData): Promise<void> {
  await requireRole('supervisor');

  const input = parseAssignInput(requestId, formData.get('workerId'));
  if (!input) redirect(failurePath(requestId, 'invalid'));

  const detail = await getRequestDetail(input.requestId);
  if (!detail) redirect(failurePath(input.requestId, 'request_not_found'));

  const workers = await getMatchingWorkers();
  const ranking = rankCandidates(buildMatchRequest(detail, new Date()), workers);
  if (!isEligibleWorker(ranking, input.workerId)) {
    redirect(failurePath(input.requestId, 'not_eligible'));
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('assign_shift', {
    p_request_id: input.requestId,
    p_worker_id: input.workerId,
  });
  const result = error ? { ok: false as const, error: 'unknown' } : parseAssignResult(data);
  if (!result.ok) redirect(failurePath(input.requestId, result.error));

  redirect(assignedPath(input.requestId, detail.currentWorker?.id ?? null));
}
