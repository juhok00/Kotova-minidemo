// Front page numbers (plan 008, AC2).
import { describe, expect, it } from 'vitest';
import type { RequestDetail, RequestStatus } from '@/features/change-requests';
import type { Qualification, WorkerData, WorkerShift } from '@/features/matching';
import { buildDashboard } from './dashboard';

// Wednesday 2026-12-02 08:00 Helsinki (winter time, +02:00).
const NOW = new Date('2026-12-02T08:00:00+02:00');
const HOUR = 3_600_000;
const inHours = (hours: number) => new Date(NOW.getTime() + hours * HOUR);

const ALWAYS = [1, 2, 3, 4, 5, 6, 7].map((isoWeekday) => ({
  isoWeekday,
  startLocal: '00:00',
  endLocal: '24:00',
}));

const shift = (id: string, startIso: string, endIso: string): WorkerShift => ({
  bookingId: id,
  siteId: `site-${id}`,
  area: 'Keskusta',
  range: { start: new Date(startIso), end: new Date(endIso) },
});

function worker(id: string, shifts: WorkerShift[] = []): WorkerData {
  return {
    id,
    name: id,
    skills: ['perus', 'lattiat', 'keittio', 'desinfiointi'],
    qualifications: [],
    contractMinutesPerWeek: 2250,
    availability: ALWAYS,
    reserveSlots: [],
    absences: [],
    shifts,
  };
}

/** A 3 h perussiivous request on a booking starting `startInHours` from NOW. */
function detail(
  id: string,
  startInHours: number,
  status: RequestStatus,
  requiredQualifications: Qualification[] = [],
): RequestDetail {
  const start = inHours(startInHours);
  return {
    id,
    status,
    kind: 'scope',
    requestedStart: null,
    requestedDurationMinutes: null,
    requestedTasks: ['perussiivous'],
    customerNote: '',
    decisionReason: null,
    createdAt: inHours(-48),
    customerName: `Asiakas ${id}`,
    booking: {
      id: `booking-${id}`,
      range: { start, end: new Date(start.getTime() + 3 * HOUR) },
      tasks: ['perussiivous'],
      status: 'scheduled',
      service: 'toimitilasiivous',
      schedule: null,
    },
    site: {
      id: `site-${id}`,
      name: `Kohde ${id}`,
      kind: 'toimitila',
      siteType: null,
      address: 'Katu 1',
      area: 'Keskusta',
      requiredQualifications,
    },
    currentWorker: null,
    regularCleaner: null,
  };
}

// Request "short" is today 13.00 - 16.00. Aino (today 18.00 - 20.00, plus a shift that started
// yesterday) and Bea (today 7.00 - 8.00, plus one tomorrow) fit it; Cecilia is busy 12.00 - 17.00.
// Shifts starting today: Aino 18.00, Bea 7.00, Cecilia 12.00 = 3.
const WORKERS = [
  worker('Aino', [
    shift('a-today', '2026-12-02T18:00:00+02:00', '2026-12-02T20:00:00+02:00'),
    shift('a-overnight', '2026-12-01T23:00:00+02:00', '2026-12-02T01:00:00+02:00'),
  ]),
  worker('Bea', [
    shift('b-today', '2026-12-02T07:00:00+02:00', '2026-12-02T08:00:00+02:00'),
    shift('b-tomorrow', '2026-12-03T08:00:00+02:00', '2026-12-03T10:00:00+02:00'),
  ]),
  worker('Cecilia', [shift('c-today', '2026-12-02T12:00:00+02:00', '2026-12-02T17:00:00+02:00')]),
];

const DETAILS = [
  // advance, new, nobody has the qualification: no fit
  detail('advance', 72, 'new', ['hygieniapassi']),
  // short notice, new: Aino and Bea fit, Cecilia overlaps
  detail('short', 5, 'new'),
  // in progress, awaiting the customer, nobody fits: not counted as "no fit"
  detail('started', -1, 'awaiting_customer', ['hygieniapassi']),
  // closed request: not on the dashboard at all
  detail('done', 30, 'approved'),
];

describe('AC2: buildDashboard', () => {
  it('AC2: rows are the open requests in queue order, each with its eligible count', () => {
    const { rows } = buildDashboard(DETAILS, WORKERS, NOW);

    expect(rows.map((row) => [row.id, row.urgency, row.eligibleCount])).toEqual([
      ['started', 'in_progress', 0],
      ['short', 'short_notice', 2],
      ['advance', 'advance', 0],
    ]);
    expect(rows[1]).toMatchObject({ siteName: 'Kohde short', customerName: 'Asiakas short' });
  });

  it('AC2: summary counts open, short notice (with in progress), no fit (new only), shifts today', () => {
    const { summary } = buildDashboard(DETAILS, WORKERS, NOW);

    expect(summary).toEqual({ open: 3, shortNotice: 2, noFit: 1, shiftsToday: 3 });
  });

  it('AC2: an awaiting_customer request with 0 eligible is not "no fit"', () => {
    const only = [detail('started', -1, 'awaiting_customer', ['hygieniapassi'])];

    expect(buildDashboard(only, WORKERS, NOW).summary.noFit).toBe(0);
  });

  it('AC2: an empty queue gives no rows and zero request numbers; shifts today still count', () => {
    const { rows, summary } = buildDashboard([], WORKERS, NOW);

    expect(rows).toEqual([]);
    expect(summary).toEqual({ open: 0, shortNotice: 0, noFit: 0, shiftsToday: 3 });
    expect(buildDashboard([], [], NOW).summary.shiftsToday).toBe(0);
  });
});
