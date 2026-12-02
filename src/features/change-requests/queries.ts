import { TASKS, type Task } from '@/features/matching';
import { createSupabaseServerClient } from '@/shared/supabase/server';
import { parseTstzRange } from '@/shared/supabase/ranges';
import { OPEN_STATUSES } from './rules';
import type { CustomerChangeRequest, RequestKind, RequestStatus } from './types';

// Runs as the logged-in user: RLS limits a customer to their own requests.

type RequestRow = {
  id: string;
  booking_id: string;
  kind: string;
  requested_start: string | null;
  requested_duration_minutes: number | null;
  requested_tasks: string[] | null;
  customer_note: string;
  status: string;
  decision_reason: string | null;
  created_at: string;
  booking: { during: unknown; site: { name: string } | null } | null;
};

function isTask(value: string): value is Task {
  return (TASKS as readonly string[]).includes(value);
}

function toCustomerRequest(row: RequestRow): CustomerChangeRequest {
  return {
    id: row.id,
    bookingId: row.booking_id,
    siteName: row.booking?.site?.name ?? '',
    bookingStart: row.booking ? parseTstzRange(String(row.booking.during)).start : null,
    kind: row.kind as RequestKind,
    requestedStart: row.requested_start ? new Date(row.requested_start) : null,
    requestedDurationMinutes: row.requested_duration_minutes,
    requestedTasks: row.requested_tasks ? row.requested_tasks.filter(isTask) : null,
    customerNote: row.customer_note,
    status: row.status as RequestStatus,
    decisionReason: row.decision_reason,
    createdAt: new Date(row.created_at),
  };
}

/** The customer's requests, newest first. */
export async function getCustomerRequests(): Promise<CustomerChangeRequest[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('change_requests')
    .select(
      'id, booking_id, kind, requested_start, requested_duration_minutes, requested_tasks, ' +
        'customer_note, status, decision_reason, created_at, ' +
        'booking:bookings(during, site:sites(name))',
    )
    .order('created_at', { ascending: false });
  if (error) throw new Error(`Could not load change requests: ${error.message}`);
  return (data as unknown as RequestRow[]).map(toCustomerRequest);
}

/** True when the booking already has a request in progress. */
export async function hasOpenRequest(bookingId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { count, error } = await supabase
    .from('change_requests')
    .select('id', { count: 'exact', head: true })
    .eq('booking_id', bookingId)
    .in('status', [...OPEN_STATUSES]);
  if (error) throw new Error(`Could not check open requests: ${error.message}`);
  return (count ?? 0) > 0;
}
