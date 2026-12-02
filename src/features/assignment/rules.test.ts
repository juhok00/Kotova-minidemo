import { describe, expect, it } from 'vitest';
import type { RankedCandidate, RankingResult } from '@/features/matching';
import type { RequestStatus } from '@/features/change-requests';
import { assignBlockReason, assignErrorMessage, isEligibleWorker, parseAssignInput } from './rules';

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
