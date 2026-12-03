import { z } from 'zod';
import {
  REGULAR_VISIT_COLUMNS,
  regularCleanerFromRows,
  parseSchedule,
  parseService,
  parseSiteKind,
  TASKS,
  type RegularCleaner,
  type RegularSchedule,
  type RegularVisitRow,
  type Service,
  type SiteKind,
  type Task,
  type TimeRange,
} from '@/features/matching';
import { createSupabaseServerClient } from '@/shared/supabase/server';
import { parseTstzRange } from '@/shared/supabase/ranges';
import { timelineWindow, type TimelineItem, type TimelineRow } from './timeline';
import type { BookingStatus, CustomerBooking, CustomerSite } from './types';

// Every query runs as the logged-in user, so RLS limits a customer to their own rows.

const BOOKING_COLUMNS = 'id, during, tasks, status, service, site:sites(name, kind)';

type BookingRow = {
  id: string;
  during: unknown;
  tasks: string[];
  status: string;
  service: string;
  site: { name: string; kind: string } | null;
};

function isTask(value: string): value is Task {
  return (TASKS as readonly string[]).includes(value);
}

type ScheduleRow = { recurrence: string; iso_weekday: number; start_local: string };

function toCustomerBooking(row: BookingRow, schedule: RegularSchedule | null): CustomerBooking {
  return {
    id: row.id,
    siteName: row.site?.name ?? '',
    siteKind: parseSiteKind(row.site?.kind),
    service: parseService(row.service),
    schedule,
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

/**
 * The customer's sites, each with its regular cleaner's first name. The name comes from
 * my_regular_cleaners(): customers cannot read the workers table (decided with the user in plan
 * 013: a household sees only its own regular cleaner's first name).
 */
export async function getCustomerSites(): Promise<CustomerSite[]> {
  const supabase = await createSupabaseServerClient();
  const [sites, cleaners] = await Promise.all([
    supabase.from('sites').select('id, name, address').order('name'),
    supabase.rpc('my_regular_cleaners'),
  ]);
  if (sites.error) throw failed('sites', sites.error.message);
  if (cleaners.error) throw failed('regular cleaners', cleaners.error.message);
  const firstNames = new Map((cleaners.data ?? []).map((row) => [row.site_id, row.first_name]));
  return sites.data.map((site) => ({ ...site, regularFirstName: firstNames.get(site.id) ?? null }));
}

/**
 * The schedules of the customer's regular-visit bookings, by booking id. Customers cannot read
 * regular_visits (the row names the cleaner), so this goes through my_booking_recurrences().
 */
async function getMySchedules(): Promise<Map<string, RegularSchedule>> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('my_booking_recurrences');
  if (error) throw failed('regular visits', error.message);
  const schedules = new Map<string, RegularSchedule>();
  for (const row of data) {
    const schedule = parseSchedule(row);
    if (schedule) schedules.set(row.booking_id, schedule);
  }
  return schedules;
}

/** All bookings visible to the user, sorted by start. */
export async function getCustomerBookings(): Promise<CustomerBooking[]> {
  const supabase = await createSupabaseServerClient();
  const [{ data, error }, schedules] = await Promise.all([
    supabase.from('bookings').select(BOOKING_COLUMNS),
    getMySchedules(),
  ]);
  if (error) throw failed('bookings', error.message);
  return (data as BookingRow[])
    .map((row) => toCustomerBooking(row, schedules.get(row.id) ?? null))
    .sort((a, b) => a.range.start.getTime() - b.range.start.getTime());
}

/** One booking, or null when it does not exist or belongs to someone else (RLS hides it). */
export async function getCustomerBooking(id: string): Promise<CustomerBooking | null> {
  const supabase = await createSupabaseServerClient();
  const [{ data, error }, schedules] = await Promise.all([
    supabase.from('bookings').select(BOOKING_COLUMNS).eq('id', id).maybeSingle(),
    getMySchedules(),
  ]);
  if (error) throw failed('booking', error.message);
  return data ? toCustomerBooking(data as BookingRow, schedules.get(id) ?? null) : null;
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

export type BookingRequestSummary = {
  id: string;
  status: string;
  kind: string;
  createdAt: Date;
};

export type BookingDetail = {
  id: string;
  range: TimeRange;
  tasks: Task[];
  status: BookingStatus;
  service: Service;
  schedule: RegularSchedule | null;
  /** The regular visit this booking was generated from, or null for a one-off booking. */
  regularVisitId: string | null;
  site: {
    id: string;
    name: string;
    kind: SiteKind;
    /** A short description of a business site, for example "Toimisto"; display only. */
    siteType: string | null;
    address: string;
    area: string;
    requiredQualifications: string[];
  };
  customerName: string;
  currentWorker: { id: string; name: string } | null;
  /** The site's regular cleaner (vakiosiivooja), if the site has regular visits. */
  regularCleaner: RegularCleaner | null;
  requests: BookingRequestSummary[];
};

type BookingDetailRow = {
  id: string;
  during: unknown;
  tasks: string[];
  status: string;
  service: string;
  regular_visit: (ScheduleRow & RegularVisitRow) | null;
  site: {
    id: string;
    name: string;
    kind: string;
    site_type: string | null;
    address: string;
    area: string;
    required_qualifications: string[];
    customer: { name: string } | null;
    regular_visits: RegularVisitRow[];
  } | null;
  shifts: { status: string; worker: { id: string; name: string } | null }[];
  change_requests: { id: string; status: string; kind: string; created_at: string }[];
};

/** One booking for the supervisor (cleaner and requests included), or null when not found. */
export async function getBookingDetail(id: string): Promise<BookingDetail | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('bookings')
    .select(
      'id, during, tasks, status, service, ' +
        `regular_visit:regular_visits(iso_weekday, start_local, ${REGULAR_VISIT_COLUMNS}), ` +
        'site:sites(id, name, kind, site_type, address, area, required_qualifications, ' +
        `customer:customers(name), regular_visits(${REGULAR_VISIT_COLUMNS})), ` +
        'shifts(status, worker:workers(id, name)), ' +
        'change_requests(id, status, kind, created_at)',
    )
    .eq('id', id)
    .maybeSingle();
  if (error) throw failed('booking', error.message);
  const row = data as unknown as BookingDetailRow | null;
  if (!row?.site) return null;
  const site = row.site;
  return {
    id: row.id,
    range: parseTstzRange(String(row.during)),
    tasks: row.tasks.filter(isTask),
    status: row.status as BookingStatus,
    service: parseService(row.service),
    schedule: parseSchedule(row.regular_visit),
    regularVisitId: row.regular_visit?.id ?? null,
    site: {
      id: site.id,
      name: site.name,
      kind: parseSiteKind(site.kind),
      siteType: site.site_type,
      address: site.address,
      area: site.area,
      requiredQualifications: site.required_qualifications,
    },
    customerName: site.customer?.name ?? '',
    currentWorker: row.shifts.find((shift) => shift.status === 'active')?.worker ?? null,
    regularCleaner: regularCleanerFromRows(row.regular_visit, site.regular_visits),
    requests: row.change_requests
      .map((request) => ({
        id: request.id,
        status: request.status,
        kind: request.kind,
        createdAt: new Date(request.created_at),
      }))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
  };
}
