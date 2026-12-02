import { z } from 'zod';
import type { WorkerData } from '@/features/matching';
import { createSupabaseServerClient } from '@/shared/supabase/server';
import { toWorkerData, type WorkerRow } from './context';
import type { AuditEvent } from './events';

// Runs as the logged-in supervisor: RLS returns cleaner data to supervisors only.

/**
 * Every cleaner with what the matching needs. All shifts are loaded, past ones included for
 * site familiarity; at demo scale (10 cleaners) that is simpler than filtering by date.
 */
export async function getMatchingWorkers(): Promise<WorkerData[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('workers')
    .select(
      'id, name, skills, qualifications, contract_minutes_per_week, ' +
        'worker_availability(iso_weekday, start_local, end_local), ' +
        'reserve_slots(during), absences(during, reason), ' +
        'shifts(booking_id, during, status, booking:bookings(site_id, site:sites(area, name)))',
    )
    .order('name');
  if (error) throw new Error(`Could not load cleaners: ${error.message}`);
  return (data as unknown as WorkerRow[]).map(toWorkerData);
}

/** A cleaner's name, or null when the id is malformed or unknown. */
export async function getWorkerName(id: string): Promise<string | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from('workers').select('name').eq('id', id).maybeSingle();
  if (error) throw new Error(`Could not load the cleaner: ${error.message}`);
  return data?.name ?? null;
}

type AuditRow = { id: number; created_at: string; action: string; details: unknown };

/** The request's audit log, oldest first. Supervisor only (RLS). */
export async function getRequestEvents(requestId: string): Promise<AuditEvent[]> {
  if (!z.uuid().safeParse(requestId).success) return [];
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('audit_log')
    .select('id, created_at, action, details')
    .eq('request_id', requestId)
    .order('created_at')
    .order('id');
  if (error) throw new Error(`Could not load events: ${error.message}`);
  return (data as AuditRow[]).map((row) => ({
    id: row.id,
    createdAt: new Date(row.created_at),
    action: row.action,
    details:
      typeof row.details === 'object' && row.details !== null
        ? (row.details as Record<string, unknown>)
        : {},
  }));
}

/** Names of all cleaners by id, for the event log. */
export async function getWorkerNames(): Promise<Map<string, string>> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from('workers').select('id, name');
  if (error) throw new Error(`Could not load cleaners: ${error.message}`);
  return new Map(data.map((row) => [row.id, row.name]));
}

export type EventWithRequest = AuditEvent & { requestId: string | null; siteName: string | null };

type AuditListRow = AuditRow & {
  request_id: string | null;
  request: { booking: { site: { name: string } | null } | null } | null;
};

/** The latest audit events, newest first, optionally only some actions. Supervisor only. */
export async function getAllEvents(
  actions: readonly string[] | null,
  limit = 100,
): Promise<EventWithRequest[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from('audit_log')
    .select(
      'id, created_at, action, details, request_id, ' +
        'request:change_requests(booking:bookings(site:sites(name)))',
    )
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);
  if (actions) query = query.in('action', [...actions]);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load events: ${error.message}`);
  return (data as unknown as AuditListRow[]).map((row) => ({
    id: row.id,
    createdAt: new Date(row.created_at),
    action: row.action,
    details:
      typeof row.details === 'object' && row.details !== null
        ? (row.details as Record<string, unknown>)
        : {},
    requestId: row.request_id,
    siteName: row.request?.booking?.site?.name ?? null,
  }));
}
