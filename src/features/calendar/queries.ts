import { buildMatchRequest, getMatchingWorkers } from '@/features/assignment';
import { formatTasks, formatTimeRange } from '@/features/bookings';
import { describeRequest, getOpenRequestDetails } from '@/features/change-requests';
import {
  parseSchedule,
  parseService,
  rankCandidates,
  serviceLabel,
  TASKS,
  type Task,
  type TimeRange,
} from '@/features/matching';
import { createSupabaseServerClient } from '@/shared/supabase/server';
import { parseTstzRange } from '@/shared/supabase/ranges';
import type { CalendarItem } from './layout';

// Runs as the logged-in supervisor: RLS returns shifts and reserve slots to supervisors only.

type ShiftRow = {
  id: string;
  during: unknown;
  worker: { id: string; name: string } | null;
  booking: {
    id: string;
    tasks: string[];
    service: string;
    regular_visit: { recurrence: string; iso_weekday: number; start_local: string } | null;
    site: { name: string; area: string } | null;
  } | null;
};

type ReserveRow = { id: string; during: unknown; worker: { id: string; name: string } | null };

function isTask(value: string): value is Task {
  return (TASKS as readonly string[]).includes(value);
}

function postgresRange(range: TimeRange): string {
  return `[${range.start.toISOString()},${range.end.toISOString()})`;
}

/**
 * Everything the calendars draw in `range`: active shifts, reserve slots and open requests at
 * their requested new time (red when no cleaner fits now). With `workerId`, only that cleaner's
 * shifts and reserve slots; requests always show.
 */
export async function getCalendarItems(
  range: TimeRange,
  now: Date,
  workerId: string | null = null,
): Promise<CalendarItem[]> {
  const supabase = await createSupabaseServerClient();
  const window = postgresRange(range);
  let shiftQuery = supabase
    .from('shifts')
    .select(
      'id, during, worker:workers(id, name), ' +
        'booking:bookings(id, tasks, service, ' +
        'regular_visit:regular_visits(recurrence, iso_weekday, start_local), site:sites(name, area))',
    )
    .eq('status', 'active')
    .overlaps('during', window);
  let reserveQuery = supabase
    .from('reserve_slots')
    .select('id, during, worker:workers(id, name)')
    .overlaps('during', window);
  if (workerId) {
    shiftQuery = shiftQuery.eq('worker_id', workerId);
    reserveQuery = reserveQuery.eq('worker_id', workerId);
  }
  const [shifts, reserves, details, workers] = await Promise.all([
    shiftQuery,
    reserveQuery,
    getOpenRequestDetails(),
    getMatchingWorkers(),
  ]);
  if (shifts.error) throw new Error(`Could not load shifts: ${shifts.error.message}`);
  if (reserves.error) throw new Error(`Could not load reserve slots: ${reserves.error.message}`);

  const shiftItems: CalendarItem[] = (shifts.data as unknown as ShiftRow[]).map((row) => {
    const itemRange = parseTstzRange(String(row.during));
    const site = row.booking?.site?.name ?? '';
    const worker = row.worker?.name ?? 'Ei siivoojaa';
    const schedule = parseSchedule(row.booking?.regular_visit);
    const service = serviceLabel(parseService(row.booking?.service ?? ''), schedule);
    return {
      id: `shift-${row.id}`,
      tone: 'shift',
      range: itemRange,
      title: site,
      subtitle: schedule ? `${worker}, vakiokäynti` : worker,
      details: [
        formatTimeRange(itemRange),
        `Palvelu: ${service}`,
        `Siivooja: ${worker}`,
        `Tehtävät: ${formatTasks((row.booking?.tasks ?? []).filter(isTask))}`,
        `Alue: ${row.booking?.site?.area ?? ''}`,
      ],
      href: row.booking ? `/tyonjohto/varaukset/${row.booking.id}` : null,
      workerId: row.worker?.id ?? null,
    };
  });

  const reserveItems: CalendarItem[] = (reserves.data as unknown as ReserveRow[]).map((row) => {
    const itemRange = parseTstzRange(String(row.during));
    const worker = row.worker?.name ?? '';
    return {
      id: `reserve-${row.id}`,
      tone: 'reserve',
      range: itemRange,
      title: `Varalla: ${worker}`,
      subtitle: '',
      details: [formatTimeRange(itemRange), 'Ilmoittautunut lisätöihin tähän aikaan'],
      href: null,
      workerId: row.worker?.id ?? null,
    };
  });

  const requestItems: CalendarItem[] = details
    .map((detail) => {
      const match = buildMatchRequest(detail, now);
      const fits = rankCandidates(match, workers).eligible.length;
      const noFit = detail.status === 'new' && fits === 0;
      return {
        id: `request-${detail.id}`,
        tone: noFit ? 'nofit' : 'request',
        range: match.range,
        title: `Pyyntö: ${detail.site.name}`,
        subtitle: noFit ? 'ei sopivaa siivoojaa' : `${fits} sopivaa`,
        details: [
          formatTimeRange(match.range),
          detail.customerName,
          ...describeRequest(detail),
          noFit ? 'Ei sopivaa siivoojaa' : `Sopivia siivoojia: ${fits}`,
        ],
        href: `/tyonjohto/pyynnot/${detail.id}`,
        workerId: null,
      } satisfies CalendarItem;
    })
    .filter((item) => item.range.start < range.end && item.range.end > range.start);

  return [...shiftItems, ...reserveItems, ...requestItems];
}
