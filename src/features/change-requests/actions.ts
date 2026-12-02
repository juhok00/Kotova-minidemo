'use server';

import { redirect } from 'next/navigation';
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
