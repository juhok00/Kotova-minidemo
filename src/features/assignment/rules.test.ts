import { describe, expect, it } from 'vitest';
import type { RankedCandidate, RankingResult } from '@/features/matching';
import type { RequestStatus } from '@/features/change-requests';
import {
  REASON_MAX_LENGTH,
  assignBlockReason,
  assignedPath,
  assignErrorMessage,
  failedPath,
  isEligibleWorker,
  isOverridableWorker,
  isSameWorker,
  parseAssignInput,
  parseReason,
  rejectedPath,
} from './rules';

const NOW = new Date('2026-12-02T10:00:00Z');
const HOUR = 3_600_000;

function detail(
  status: RequestStatus,
  startOffsetMs: number,
  bookingStatus: 'scheduled' | 'cancelled' = 'scheduled',
) {
  const start = new Date(NOW.getTime() + startOffsetMs);
  return {
    status,
    booking: {
      id: 'booking-1',
      range: { start, end: new Date(start.getTime() + 3 * HOUR) },
      tasks: ['perussiivous' as const],
      status: bookingStatus,
      service: 'toimitilasiivous' as const,
      schedule: null,
    },
  };
}

describe('assignBlockReason', () => {
  it('AC12: a new request on a future scheduled booking can be assigned', () => {
    expect(assignBlockReason(detail('new', 48 * HOUR), NOW)).toBeNull();
  });

  it('AC12: a request awaiting the customer cannot be assigned', () => {
    expect(assignBlockReason(detail('awaiting_customer', 48 * HOUR), NOW)).toBe(
      'Odottaa asiakkaan valintaa',
    );
  });

  it.each<RequestStatus>(['approved', 'rejected', 'cancelled'])(
    'AC12: a %s request is already handled',
    (status) => {
      expect(assignBlockReason(detail(status, 48 * HOUR), NOW)).toBe('Pyyntö on jo käsitelty');
    },
  );

  it('AC12: a cancelled booking cannot be assigned', () => {
    expect(assignBlockReason(detail('new', 48 * HOUR, 'cancelled'), NOW)).toBe('Varaus on peruttu');
  });

  it('AC12: a booking starting exactly now has already started', () => {
    expect(assignBlockReason(detail('new', 0), NOW)).toBe('Siivous on jo alkanut');
  });

  it('AC12: a booking that started earlier has already started', () => {
    expect(assignBlockReason(detail('new', -HOUR), NOW)).toBe('Siivous on jo alkanut');
  });
});

describe('assignErrorMessage', () => {
  it.each([
    ['conflict', 'Siivooja ehdittiin varata toiseen työhön. Ehdokkaat on päivitetty.'],
    ['not_eligible', 'Siivooja ei enää täytä kaikkia ehtoja. Ehdokkaat on päivitetty.'],
    ['request_not_open', 'Pyyntö on jo käsitelty.'],
    ['booking_not_open', 'Siivous on jo alkanut tai varaus on peruttu.'],
    ['request_not_found', 'Pyyntöä tai siivoojaa ei löytynyt.'],
    ['worker_not_found', 'Pyyntöä tai siivoojaa ei löytynyt.'],
    ['invalid', 'Pyyntöä tai siivoojaa ei löytynyt.'],
  ])('AC11: maps %s to its message', (code, message) => {
    expect(assignErrorMessage(code)).toBe(message);
  });

  it.each([['something_else'], [''], [null], [undefined]])(
    'AC11: unknown or missing code %s gives the generic message',
    (code) => {
      expect(assignErrorMessage(code)).toBe('Määräys epäonnistui. Yritä uudelleen.');
    },
  );
});

const REQUEST_ID = '6f1c2b8e-1d3a-4c5b-9e7f-0a1b2c3d4e5f';
const WORKER_ID = '0b9a8c7d-6e5f-4a3b-8c2d-1e0f9a8b7c6d';

describe('parseAssignInput', () => {
  it('AC10: accepts two valid uuids', () => {
    expect(parseAssignInput(REQUEST_ID, WORKER_ID)).toEqual({
      requestId: REQUEST_ID,
      workerId: WORKER_ID,
    });
  });

  it.each([
    ['malformed request id', 'not-a-uuid', WORKER_ID],
    ['malformed worker id', REQUEST_ID, 'not-a-uuid'],
    ['missing worker id', REQUEST_ID, null],
    ['empty worker id', REQUEST_ID, ''],
  ])('AC10: rejects a %s', (_label, requestId, workerId) => {
    expect(parseAssignInput(requestId, workerId)).toBeNull();
  });
});

describe('isEligibleWorker', () => {
  const candidate = (workerId: string): RankedCandidate => ({
    workerId,
    name: workerId,
    score: 1,
    scoreParts: [],
    explanation: [],
    weekMinutes: 0,
    inReserve: false,
    metQualifications: [],
  });
  const ranking: RankingResult = {
    eligible: [candidate('aino'), candidate('sanna')],
    nearMatches: [
      {
        ...candidate('timo'),
        violations: [{ code: 'travel_buffer', overridable: false, text: 'Siirtymäaika ei riitä' }],
        canOverride: false,
      },
    ],
  };

  it('AC10: true for a worker among the eligible candidates', () => {
    expect(isEligibleWorker(ranking, 'sanna')).toBe(true);
  });

  it('AC10: false for a near-match', () => {
    expect(isEligibleWorker(ranking, 'timo')).toBe(false);
  });

  it('AC10: false for a worker not in the ranking at all', () => {
    expect(isEligibleWorker(ranking, 'unknown')).toBe(false);
  });
});

// Plan 006 additions.

describe('006 AC10: assignBlockReason refuses a requested time that has passed (BUG-002)', () => {
  const withRequested = (
    requestedOffsetMs: number | null,
    status: RequestStatus = 'new',
    bookingOffsetMs = 48 * HOUR,
  ) => ({
    ...detail(status, bookingOffsetMs),
    requestedStart: requestedOffsetMs === null ? null : new Date(NOW.getTime() + requestedOffsetMs),
  });

  it('006 AC10: a requested start in the past blocks assignment', () => {
    expect(assignBlockReason(withRequested(-HOUR), NOW)).toBe('Pyydetty aika on jo mennyt');
  });

  it('006 AC10: a requested start exactly now blocks assignment', () => {
    expect(assignBlockReason(withRequested(0), NOW)).toBe('Pyydetty aika on jo mennyt');
  });

  it('006 AC10: a requested start in the future is assignable', () => {
    expect(assignBlockReason(withRequested(1000), NOW)).toBeNull();
  });

  it('006 AC10: no requested start (scope change only) is assignable', () => {
    expect(assignBlockReason(withRequested(null), NOW)).toBeNull();
  });

  it('006 AC10: status and started checks come first', () => {
    expect(assignBlockReason(withRequested(-HOUR, 'approved'), NOW)).toBe('Pyyntö on jo käsitelty');
    expect(assignBlockReason(withRequested(-HOUR, 'new', -HOUR), NOW)).toBe(
      'Siivous on jo alkanut',
    );
  });
});

describe('006 AC6 and AC10: new assign error messages', () => {
  it.each([
    ['reason_required', 'Kirjoita perustelu.'],
    ['not_overridable', 'Siivoojaa ei voi enää määrätä poikkeuksena. Ehdokkaat on päivitetty.'],
    ['requested_time_passed', 'Pyydetty aika on jo mennyt.'],
  ])('006: maps %s to its message', (code, message) => {
    expect(assignErrorMessage(code)).toBe(message);
  });
});

describe('006 AC5 and AC7: parseReason', () => {
  it('006: returns the trimmed reason', () => {
    expect(parseReason('  Asiakas pyysi  ')).toBe('Asiakas pyysi');
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['only whitespace and newlines', ' \n\t '],
    ['missing', null],
    ['not a string', 42],
    ['too long', 'a'.repeat(REASON_MAX_LENGTH + 1)],
  ])('006: rejects a reason that is %s', (_label, value) => {
    expect(parseReason(value)).toBeNull();
  });

  it('006: accepts exactly the maximum length, also after trimming surrounding spaces', () => {
    const max = 'a'.repeat(REASON_MAX_LENGTH);
    expect(parseReason(max)).toBe(max);
    expect(parseReason(`  ${max}  `)).toBe(max);
  });
});

describe('006 AC6: isOverridableWorker', () => {
  const candidate = (workerId: string): RankedCandidate => ({
    workerId,
    name: workerId,
    score: 1,
    scoreParts: [],
    explanation: [],
    weekMinutes: 0,
    inReserve: false,
    metQualifications: [],
  });
  const ranking: RankingResult = {
    eligible: [candidate('aino')],
    nearMatches: [
      {
        ...candidate('pekka'),
        violations: [{ code: 'over_contract', overridable: true, text: 'Ylittää sopimustunnit' }],
        canOverride: true,
      },
      {
        ...candidate('elina'),
        violations: [
          { code: 'missing_qualification', overridable: false, text: 'Puuttuu hygieniapassi' },
        ],
        canOverride: false,
      },
    ],
  };

  it('006 AC6: true for an eligible worker', () => {
    expect(isOverridableWorker(ranking, 'aino')).toBe(true);
  });

  it('006 AC6: true for a near-match whose violations are all overridable', () => {
    expect(isOverridableWorker(ranking, 'pekka')).toBe(true);
  });

  it('006 AC6: false for a near-match with a non-overridable violation', () => {
    expect(isOverridableWorker(ranking, 'elina')).toBe(false);
  });

  it('006 AC6: false for a worker not in the ranking', () => {
    expect(isOverridableWorker(ranking, 'unknown')).toBe(false);
  });
});

describe('006 AC5: assignedPath', () => {
  it('006 AC5: adds poikkeus=1 only for an override', () => {
    expect(assignedPath('r1', 'w1', { override: true })).toBe(
      '/tyonjohto/pyynnot/r1?maaratty=1&aiempi=w1&poikkeus=1',
    );
    expect(assignedPath('r1', 'w1')).toBe('/tyonjohto/pyynnot/r1?maaratty=1&aiempi=w1');
    expect(assignedPath('r1', null, { override: false })).toBe('/tyonjohto/pyynnot/r1?maaratty=1');
  });
});

describe('006 AC12: isSameWorker compares ids', () => {
  it('006 AC12: true only when both ids are equal and present', () => {
    expect(isSameWorker('w1', 'w1')).toBe(true);
    expect(isSameWorker('w1', 'w2')).toBe(false);
    expect(isSameWorker(null, 'w1')).toBe(false);
    expect(isSameWorker(null, null)).toBe(false);
  });
});

describe('010 AC6: redirect paths keep the return path', () => {
  const back = '/tyonjohto/kalenteri?kuukausi=2026-12&paiva=2026-12-09';

  function query(path: string): URLSearchParams {
    return new URLSearchParams(path.split('?')[1]);
  }

  it('010 AC6: without a return path no paluu is added', () => {
    expect(query(assignedPath('r1', 'w1', { override: true })).has('paluu')).toBe(false);
    expect(rejectedPath('r1')).toBe('/tyonjohto/pyynnot/r1?hylatty=1');
    expect(failedPath('r1', 'conflict')).toBe('/tyonjohto/pyynnot/r1?virhe=conflict');
  });

  it('010 AC6: assignedPath adds paluu and keeps its own values', () => {
    const path = assignedPath('r1', 'w1', { override: true, returnPath: back });
    expect(path.startsWith('/tyonjohto/pyynnot/r1?')).toBe(true);
    const q = query(path);
    expect(q.get('maaratty')).toBe('1');
    expect(q.get('aiempi')).toBe('w1');
    expect(q.get('poikkeus')).toBe('1');
    expect(q.get('paluu')).toBe(back);
  });

  it('010 AC6: rejectedPath adds paluu', () => {
    const q = query(rejectedPath('r1', back));
    expect(q.get('hylatty')).toBe('1');
    expect(q.get('paluu')).toBe(back);
  });

  it('010 AC6: failedPath adds paluu and keeps the error code', () => {
    const path = failedPath('r1', 'conflict', back);
    expect(path.startsWith('/tyonjohto/pyynnot/r1?')).toBe(true);
    const q = query(path);
    expect(q.get('virhe')).toBe('conflict');
    expect(q.get('paluu')).toBe(back);
  });
});
