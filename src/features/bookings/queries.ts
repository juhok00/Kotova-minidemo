import { TASKS, type Task, type TimeRange } from '@/features/matching';
import { createSupabaseServerClient } from '@/shared/supabase/server';
import { parseTstzRange } from '@/shared/supabase/ranges';
import { timelineWindow, type TimelineItem, type TimelineRow } from './timeline';
import type { BookingStatus, CustomerBooking, CustomerSite } from './types';

// Every query runs as the logged-in user, so RLS limits a customer to their own rows.

const BOOKING_COLUMNS = 'id, during, tasks, status, site:sites(name)';

type BookingRow = {
  id: string;
  during: unknown;
  tasks: string[];
  status: string;
  site: { name: string } | null;
};

function isTask(value: string): value is Task {
  return (TASKS as readonly string[]).includes(value);
}

function toCustomerBooking(row: BookingRow): CustomerBooking {
  return {
    id: row.id,
    siteName: row.site?.name ?? '',
    range: parseTstzRange(String(row.during)),
    tasks: row.tasks.filter(isTask),
    status: row.status as BookingStatus,
  };
}

function failed(what: string, message: string): Error {
  return new Error(`Could not load ${what}: ${message}`);
}

/** The logged-in customer's company name, or null if none is visible. */
export async function getCustomerName(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from('customers').select('name').maybeSingle();
  if (error) throw failed('customer', error.message);
  return data?.name ?? null;
}

export async function getCustomerSites(): Promise<CustomerSite[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from('sites').select('id, name, address').order('name');
  if (error) throw failed('sites', error.message);
  return data;
}

/** All bookings visible to the user, sorted by start. */
export async function getCustomerBookings(): Promise<CustomerBooking[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from('bookings').select(BOOKING_COLUMNS);
  if (error) throw failed('bookings', error.message);
  return (data as BookingRow[])
    .map(toCustomerBooking)
    .sort((a, b) => a.range.start.getTime() - b.range.start.getTime());
}

/** One booking, or null when it does not exist or belongs to someone else (RLS hides it). */
export async function getCustomerBooking(id: string): Promise<CustomerBooking | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('bookings')
    .select(BOOKING_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (error) throw failed('booking', error.message);
  return data ? toCustomerBooking(data as BookingRow) : null;
}

type TimelineWorkerRow = {
  id: string;
  name: string;
  shifts: {
    booking_id: string;
    during: unknown;
    booking: { site: { name: string } | null } | null;
  }[];
  reserve_slots: { during: unknown }[];
  absences: { during: unknown; reason: string }[];
};

function postgresRange(range: TimeRange): string {
  return `[${range.start.toISOString()},${range.end.toISOString()})`;
}

/**
 * Every cleaner with their active shifts, reserve slots and absences that touch the visible
 * part of the given Helsinki day. Supervisor only (RLS hides all of it from customers).
 */
export async function getDayTimeline(day: Date): Promise<TimelineRow[]> {
  const window = postgresRange(timelineWindow(day));
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('workers')
    .select(
      'id, name, shifts(booking_id, during, booking:bookings(site:sites(name))), ' +
        'reserve_slots(during), absences(during, reason)',
    )
    .eq('shifts.status', 'active')
    .overlaps('shifts.during', window)
    .overlaps('reserve_slots.during', window)
    .overlaps('absences.during', window)
    .order('name');
  if (error) throw failed('day timeline', error.message);

  return (data as unknown as TimelineWorkerRow[]).map((row) => ({
    workerId: row.id,
    name: row.name,
    items: [
      ...row.shifts.map((shift): TimelineItem => ({
        kind: 'shift',
        range: parseTstzRange(String(shift.during)),
        bookingId: shift.booking_id,
        siteName: shift.booking?.site?.name ?? '',
      })),
      ...row.reserve_slots.map((slot): TimelineItem => ({
        kind: 'reserve',
        range: parseTstzRange(String(slot.during)),
      })),
      ...row.absences.map((absence): TimelineItem => ({
        kind: 'absence',
        range: parseTstzRange(String(absence.during)),
        reason: absence.reason,
      })),
    ].sort((a, b) => a.range.start.getTime() - b.range.start.getTime()),
  }));
}
