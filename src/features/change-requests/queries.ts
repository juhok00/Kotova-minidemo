import { z } from 'zod';
import {
  REGULAR_VISIT_COLUMNS,
  regularCleanerFromRows,
  parseSchedule,
  parseService,
  parseSiteKind,
  QUALIFICATIONS,
  TASKS,
  type Qualification,
  type RegularVisitRow,
  type Task,
} from '@/features/matching';
import { createSupabaseServerClient } from '@/shared/supabase/server';
import { parseTstzRange } from '@/shared/supabase/ranges';
import { buildQueue, type QueueRequest } from './queue';
import { OPEN_STATUSES } from './rules';
import type {
  CustomerChangeRequest,
  CustomerSlotOffer,
  RequestDetail,
  RequestKind,
  RequestStatus,
  SupervisorQueueItem,
} from './types';

// Runs as the logged-in user: RLS limits a customer to their own requests, and only a
// supervisor can read the cleaner data the detail query embeds.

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

function isQualification(value: string): value is Qualification {
  return (QUALIFICATIONS as readonly string[]).includes(value);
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
    offers: [],
  };
}

/**
 * The customer's open offers by request id, through my_slot_offers(): the customer cannot read
 * slot_offers itself, because each row names a cleaner.
 */
async function getCustomerOffers(): Promise<Map<string, CustomerSlotOffer[]>> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('my_slot_offers');
  if (error) throw new Error(`Could not load offered times: ${error.message}`);
  const offers = new Map<string, CustomerSlotOffer[]>();
  for (const row of data ?? []) {
    const range = parseTstzRange(String(row.during));
    const list = offers.get(row.request_id) ?? [];
    list.push({ start: range.start, end: range.end, regularFirstName: row.regular_first_name });
    offers.set(row.request_id, list);
  }
  return offers;
}

/** The customer's requests, newest first, with the times offered to them. */
export async function getCustomerRequests(): Promise<CustomerChangeRequest[]> {
  const supabase = await createSupabaseServerClient();
  const [{ data, error }, offers] = await Promise.all([
    supabase
      .from('change_requests')
      .select(
        'id, booking_id, kind, requested_start, requested_duration_minutes, requested_tasks, ' +
          'customer_note, status, decision_reason, created_at, ' +
          'booking:bookings(during, site:sites(name))',
      )
      .order('created_at', { ascending: false }),
    getCustomerOffers(),
  ]);
  if (error) throw new Error(`Could not load change requests: ${error.message}`);
  return (data as unknown as RequestRow[]).map((row) => ({
    ...toCustomerRequest(row),
    offers: offers.get(row.id) ?? [],
  }));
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

const REQUEST_FIELDS =
  'id, kind, status, requested_start, requested_duration_minutes, requested_tasks, created_at';

type RequestFieldsRow = {
  id: string;
  kind: string;
  status: string;
  requested_start: string | null;
  requested_duration_minutes: number | null;
  requested_tasks: string[] | null;
  created_at: string;
};

function requestFields(row: RequestFieldsRow) {
  return {
    id: row.id,
    kind: row.kind as RequestKind,
    status: row.status as RequestStatus,
    requestedStart: row.requested_start ? new Date(row.requested_start) : null,
    requestedDurationMinutes: row.requested_duration_minutes,
    requestedTasks: row.requested_tasks ? row.requested_tasks.filter(isTask) : null,
    createdAt: new Date(row.created_at),
  };
}

type QueueRow = RequestFieldsRow & {
  booking: {
    during: unknown;
    site: { name: string; customer: { name: string } | null } | null;
  } | null;
};

/** Open requests for the supervisor, in queue order with urgency computed at `now`. */
export async function getSupervisorQueue(now: Date): Promise<SupervisorQueueItem[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('change_requests')
    .select(
      `${REQUEST_FIELDS}, booking:bookings(during, site:sites(name, customer:customers(name)))`,
    )
    .in('status', [...OPEN_STATUSES]);
  if (error) throw new Error(`Could not load the request queue: ${error.message}`);
  const requests: QueueRequest[] = (data as unknown as QueueRow[])
    .filter((row) => row.booking !== null)
    .map((row) => ({
      ...requestFields(row),
      customerName: row.booking?.site?.customer?.name ?? '',
      siteName: row.booking?.site?.name ?? '',
      bookingRange: parseTstzRange(String(row.booking?.during)),
    }));
  return buildQueue(requests, now);
}

type DetailRow = RequestFieldsRow & {
  customer_note: string;
  decision_reason: string | null;
  booking: {
    id: string;
    during: unknown;
    tasks: string[];
    status: string;
    service: string;
    regular_visit:
      (RegularVisitRow & { recurrence: string; iso_weekday: number; start_local: string }) | null;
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
  } | null;
};

const DETAIL_SELECT =
  `${REQUEST_FIELDS}, customer_note, decision_reason, ` +
  'booking:bookings(id, during, tasks, status, service, ' +
  `regular_visit:regular_visits(iso_weekday, start_local, ${REGULAR_VISIT_COLUMNS}), ` +
  'site:sites(id, name, kind, site_type, address, area, required_qualifications, ' +
  `customer:customers(name), regular_visits(${REGULAR_VISIT_COLUMNS})), ` +
  'shifts(status, worker:workers(id, name)))';

function toRequestDetail(row: DetailRow | null): RequestDetail | null {
  const booking = row?.booking;
  const site = booking?.site;
  if (!row || !booking || !site) return null;

  const activeShift = booking.shifts.find((shift) => shift.status === 'active');
  return {
    ...requestFields(row),
    customerNote: row.customer_note,
    decisionReason: row.decision_reason,
    customerName: site.customer?.name ?? '',
    booking: {
      id: booking.id,
      range: parseTstzRange(String(booking.during)),
      tasks: booking.tasks.filter(isTask),
      status: booking.status === 'cancelled' ? 'cancelled' : 'scheduled',
      service: parseService(booking.service),
      schedule: parseSchedule(booking.regular_visit),
    },
    site: {
      id: site.id,
      name: site.name,
      kind: parseSiteKind(site.kind),
      siteType: site.site_type,
      address: site.address,
      area: site.area,
      requiredQualifications: site.required_qualifications.filter(isQualification),
    },
    currentWorker: activeShift?.worker ?? null,
    regularCleaner: regularCleanerFromRows(booking.regular_visit, site.regular_visits),
  };
}

/** One request for the supervisor, or null when the id is malformed or unknown. */
export async function getRequestDetail(id: string): Promise<RequestDetail | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('change_requests')
    .select(DETAIL_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the request: ${error.message}`);
  return toRequestDetail(data as unknown as DetailRow | null);
}

/** Every open request (new or awaiting the customer) with its details, for the dashboard. */
export async function getOpenRequestDetails(): Promise<RequestDetail[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('change_requests')
    .select(DETAIL_SELECT)
    .in('status', [...OPEN_STATUSES]);
  if (error) throw new Error(`Could not load open requests: ${error.message}`);
  return (data as unknown as DetailRow[]).flatMap((row) => toRequestDetail(row) ?? []);
}

/** How many requests are open, for the menu badge. */
export async function countOpenRequests(): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const { count, error } = await supabase
    .from('change_requests')
    .select('id', { count: 'exact', head: true })
    .in('status', [...OPEN_STATUSES]);
  if (error) throw new Error(`Could not count open requests: ${error.message}`);
  return count ?? 0;
}
