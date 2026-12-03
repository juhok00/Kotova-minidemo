'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getCustomerBooking } from '@/features/bookings';
import { requireRole } from '@/features/auth';
import type { TablesInsert } from '@/shared/supabase/database.types';
import { createSupabaseServerClient } from '@/shared/supabase/server';
import { changeRequestErrorMessage } from './rules';
import { parseChangeRequestForm, type ChangeRequestFieldErrors } from './schemas';

type CustomerInsert = Pick<
  TablesInsert<'change_requests'>,
  | 'booking_id'
  | 'kind'
  | 'requested_start'
  | 'requested_duration_minutes'
  | 'requested_tasks'
  | 'customer_note'
>;

export type CreateRequestState = {
  fieldErrors: ChangeRequestFieldErrors;
  error: string | null;
};

export async function createChangeRequest(
  bookingId: string,
  _previous: CreateRequestState,
  formData: FormData,
): Promise<CreateRequestState> {
  await requireRole('customer');

  const booking = await getCustomerBooking(bookingId);
  if (!booking) return { fieldErrors: {}, error: 'Varausta ei löytynyt.' };

  const parsed = parseChangeRequestForm(formData, booking, new Date());
  if (!parsed.ok) return { fieldErrors: parsed.fieldErrors, error: null };

  const { data } = parsed;
  const supabase = await createSupabaseServerClient();
  // Only the columns customers are granted. customer_id, status and urgency come from the
  // database, and RLS checks the booking is theirs, scheduled and not started.
  const row: CustomerInsert = {
    booking_id: booking.id,
    kind: data.kind,
    requested_start: data.requestedStart?.toISOString() ?? null,
    requested_duration_minutes: data.requestedDurationMinutes,
    requested_tasks: data.requestedTasks,
    customer_note: data.customerNote,
  };
  // The generated type marks customer_id and urgency_at_creation as required because they are
  // not null; the before-insert trigger fills them, and customers have no grant to set them.
  const { error } = await supabase
    .from('change_requests')
    .insert(row as TablesInsert<'change_requests'>);
  if (error) return { fieldErrors: {}, error: changeRequestErrorMessage(error.code) };

  redirect('/asiakas?luotu=1');
}

/** The {ok, error} result of the customer RPCs. */
function rpcOutcome(data: unknown, failed: boolean): string | null {
  if (failed) return 'unknown';
  if (typeof data === 'object' && data !== null && 'ok' in data) {
    if (data.ok === true) return null;
    if ('error' in data && typeof data.error === 'string') return data.error;
  }
  return 'unknown';
}

const choiceSchema = z.object({ requestId: z.uuid(), start: z.iso.datetime() });

/**
 * The customer picks one offered time (choose_slot RPC). The database assigns the cleaner the
 * time was offered for, or sends the request back to the supervisor if that cleaner was taken.
 */
export async function chooseSlot(requestId: string, formData: FormData): Promise<void> {
  await requireRole('customer');
  const parsed = choiceSchema.safeParse({ requestId, start: formData.get('start') });
  if (!parsed.success) redirect('/asiakas?virhe=unknown');

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('choose_slot', {
    p_request_id: parsed.data.requestId,
    p_start: parsed.data.start,
  });
  const code = rpcOutcome(data, error !== null);
  redirect(code ? `/asiakas?virhe=${encodeURIComponent(code)}` : '/asiakas?valittu=1');
}

/** None of the offered times suit: the request goes back to the supervisor (decline_slots). */
export async function declineSlots(requestId: string): Promise<void> {
  await requireRole('customer');
  if (!z.uuid().safeParse(requestId).success) redirect('/asiakas?virhe=unknown');

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('decline_slots', { p_request_id: requestId });
  const code = rpcOutcome(data, error !== null);
  redirect(code ? `/asiakas?virhe=${encodeURIComponent(code)}` : '/asiakas?palautettu=1');
}
