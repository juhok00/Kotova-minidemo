import { describe, expect, it } from 'vitest';
import { rankCandidates } from '@/features/matching';
import type { RequestDetail } from '@/features/change-requests';
import { buildMatchRequest, toWorkerData, type WorkerRow } from './context';

// Ranges are written as PostgREST returns tstzrange text. Winter time: Helsinki is UTC+2.
const tstz = (startUtc: string, endUtc: string) => `["${startUtc}+00","${endUtc}+00")`;
const at = (iso: string): Date => new Date(iso);
const ALL_WEEK = [1, 2, 3, 4, 5, 6, 7].map((day) => ({
  iso_weekday: day,
  start_local: '00:00:00',
  end_local: '24:00:00',
}));

function workerRow(overrides: Partial<WorkerRow> & { id: string }): WorkerRow {
  return {
    name: overrides.id,
    skills: ['perus', 'lattiat', 'keittio', 'desinfiointi'],
    qualifications: [],
    contract_minutes_per_week: 2250,
    worker_availability: ALL_WEEK,
    reserve_slots: [],
    absences: [],
    shifts: [],
    ...overrides,
  };
}

function shiftRow(bookingId: string, during: string, status = 'active', area = 'Keskusta') {
  return {
    booking_id: bookingId,
    during,
    status,
    booking: { site_id: `site-${bookingId}`, site: { area } },
  };
}

describe('toWorkerData', () => {
  it('AC8: drops cancelled shifts, keeps past active shifts with their site id and area', () => {
    const data = toWorkerData(
      workerRow({
        id: 'w1',
        shifts: [
          shiftRow('past', tstz('2026-01-05 08:00:00', '2026-01-05 11:00:00'), 'active', 'Itä'),
          shiftRow('gone', tstz('2026-12-03 08:00:00', '2026-12-03 11:00:00'), 'cancelled'),
          shiftRow('next', tstz('2026-12-04 08:00:00', '2026-12-04 11:00:00'), 'active', 'Länsi'),
        ],
      }),
    );

    expect(data.shifts).toEqual([
      {
        bookingId: 'past',
        siteId: 'site-past',
        area: 'Itä',
        range: { start: at('2026-01-05T08:00:00Z'), end: at('2026-01-05T11:00:00Z') },
      },
      {
        bookingId: 'next',
        siteId: 'site-next',
        area: 'Länsi',
        range: { start: at('2026-12-04T08:00:00Z'), end: at('2026-12-04T11:00:00Z') },
      },
    ]);
  });

  it('AC8: parses reserve slot and absence ranges', () => {
    const data = toWorkerData(
      workerRow({
        id: 'w1',
        reserve_slots: [{ during: tstz('2026-12-02 06:00:00', '2026-12-02 14:00:00') }],
        absences: [
          { during: tstz('2026-12-05 00:00:00', '2026-12-06 00:00:00'), reason: 'Lääkäri' },
        ],
      }),
    );

    expect(data.reserveSlots).toEqual([
      { start: at('2026-12-02T06:00:00Z'), end: at('2026-12-02T14:00:00Z') },
    ]);
    expect(data.absences).toEqual([
      {
        range: { start: at('2026-12-05T00:00:00Z'), end: at('2026-12-06T00:00:00Z') },
        reason: 'Lääkäri',
      },
    ]);
  });

  it('AC8: keeps only known skills and qualifications', () => {
    const data = toWorkerData(
      workerRow({
        id: 'w1',
        skills: ['perus', 'lentaminen', 'keittio'],
        qualifications: ['hygieniapassi', 'ajokortti'],
      }),
    );

    expect(data.skills).toEqual(['perus', 'keittio']);
    expect(data.qualifications).toEqual(['hygieniapassi']);
  });
});

const NOW = at('2026-11-25T08:00:00+02:00');

function requestDetail(overrides: Partial<RequestDetail> = {}): RequestDetail {
  return {
    id: 'req-1',
    status: 'new',
    kind: 'move',
    requestedStart: null,
    requestedDurationMinutes: null,
    requestedTasks: null,
    customerNote: '',
    decisionReason: null,
    createdAt: at('2026-11-20T08:00:00+02:00'),
    customerName: 'Asiakas Oy',
    booking: {
      id: 'booking-1',
      range: { start: at('2026-12-02T10:00:00+02:00'), end: at('2026-12-02T13:00:00+02:00') },
      tasks: ['perussiivous'],
      status: 'scheduled',
      service: 'toimitilasiivous',
      schedule: null,
    },
    site: {
      id: 'S1',
      name: 'Kohde',
      kind: 'toimitila',
      siteType: null,
      address: 'Katu 1',
      area: 'Keskusta',
      requiredQualifications: ['hygieniapassi'],
    },
    currentWorker: { id: 'sanna', name: 'Sanna' },
    regularCleaner: null,
    ...overrides,
  };
}

describe('buildMatchRequest', () => {
  it('AC8: a move with only a new start keeps the old duration and tasks', () => {
    const match = buildMatchRequest(
      requestDetail({ requestedStart: at('2026-12-03T14:00:00+02:00') }),
      NOW,
    );

    expect(match.range).toEqual({
      start: at('2026-12-03T14:00:00+02:00'),
      end: at('2026-12-03T17:00:00+02:00'),
    });
    expect(match.tasks).toEqual(['perussiivous']);
    expect(match.bookingId).toBe('booking-1');
    expect(match.site).toEqual({
      id: 'S1',
      area: 'Keskusta',
      requiredQualifications: ['hygieniapassi'],
    });
  });

  it('AC8: a scope request with only tasks keeps the old range and uses the new tasks', () => {
    const match = buildMatchRequest(
      requestDetail({ kind: 'scope', requestedTasks: ['perussiivous', 'ikkunanpesu'] }),
      NOW,
    );

    expect(match.range).toEqual({
      start: at('2026-12-02T10:00:00+02:00'),
      end: at('2026-12-02T13:00:00+02:00'),
    });
    expect(match.tasks).toEqual(['perussiivous', 'ikkunanpesu']);
  });

  it('AC8: a scope request with only a new duration keeps the old start', () => {
    const match = buildMatchRequest(
      requestDetail({ kind: 'scope', requestedDurationMinutes: 300 }),
      NOW,
    );

    expect(match.range).toEqual({
      start: at('2026-12-02T10:00:00+02:00'),
      end: at('2026-12-02T15:00:00+02:00'),
    });
  });

  it('AC8: the current worker comes from the active shift, null when there is none', () => {
    expect(buildMatchRequest(requestDetail(), NOW).currentWorkerId).toBe('sanna');
    expect(
      buildMatchRequest(requestDetail({ currentWorker: null }), NOW).currentWorkerId,
    ).toBeNull();
  });

  it('AC8: urgency is computed at read time from the given now', () => {
    const detail = requestDetail();

    expect(buildMatchRequest(detail, NOW).urgency).toBe('advance');
    expect(buildMatchRequest(detail, at('2026-12-01T20:00:00+02:00')).urgency).toBe('short_notice');
    expect(buildMatchRequest(detail, NOW).now).toEqual(NOW);
  });
});

describe('rankCandidates on toWorkerData output', () => {
  // Booking 2026-12-02 10:00 to 13:00 Helsinki = 08:00 to 11:00 UTC, site in Keskusta.
  const detail = requestDetail({
    currentWorker: null,
    site: { ...requestDetail().site, requiredQualifications: [] },
  });

  it('AC7: a reserve volunteer over contract hours is eligible, with the reserve noted', () => {
    const laura = toWorkerData(
      workerRow({
        id: 'laura',
        contract_minutes_per_week: 60,
        worker_availability: [],
        reserve_slots: [{ during: tstz('2026-12-02 06:00:00', '2026-12-02 14:00:00') }],
      }),
    );

    const result = rankCandidates(buildMatchRequest(detail, NOW), [laura]);

    expect(result.eligible.map((c) => c.workerId)).toEqual(['laura']);
    expect(result.eligible[0].inReserve).toBe(true);
  });

  it('AC7: a cleaner with a different-area shift inside the 30 min buffer is a near-match', () => {
    const timo = toWorkerData(
      workerRow({
        id: 'timo',
        // Ends 07:45 UTC = 09:45 Helsinki, only 15 min before the 10:00 start, in another area.
        shifts: [
          shiftRow('other', tstz('2026-12-02 05:00:00', '2026-12-02 07:45:00'), 'active', 'Itä'),
        ],
      }),
    );

    const result = rankCandidates(buildMatchRequest(detail, NOW), [timo]);

    expect(result.eligible).toEqual([]);
    expect(result.nearMatches.map((n) => n.workerId)).toEqual(['timo']);
    expect(result.nearMatches[0].violations.map((v) => v.code)).toContain('travel_buffer');
  });

  it('AC7: a cancelled shift in the same slot no longer blocks the cleaner', () => {
    const aino = toWorkerData(
      workerRow({
        id: 'aino',
        shifts: [shiftRow('old', tstz('2026-12-02 08:00:00', '2026-12-02 11:00:00'), 'cancelled')],
      }),
    );

    const result = rankCandidates(buildMatchRequest(detail, NOW), [aino]);

    expect(result.eligible.map((c) => c.workerId)).toEqual(['aino']);
  });
});

describe('AC5 (plan 012): buildMatchRequest passes the regular cleaner', () => {
  it('AC5: the regular cleaner id and recurrence reach the match request', () => {
    const match = buildMatchRequest(
      requestDetail({
        regularCleaner: { workerId: 'maija', name: 'Maija Korhonen', recurrence: 'biweekly' },
      }),
      NOW,
    );

    expect(match.regularCleaner).toEqual({ workerId: 'maija', recurrence: 'biweekly' });
  });

  it('AC5: no regular cleaner gives null', () => {
    expect(
      buildMatchRequest(requestDetail({ regularCleaner: null }), NOW).regularCleaner,
    ).toBeNull();
  });
});
