import { describe, expect, it } from 'vitest';
import {
  changeRequestErrorMessage,
  describeRequest,
  isOpenStatus,
  requestBlockReason,
  STATUS_LABELS,
} from './rules';
import { REQUEST_STATUSES } from './types';

const NOW = new Date('2026-12-02T10:00:00Z');
const HOUR = 3_600_000;

function booking(startOffsetMs: number, status: 'scheduled' | 'cancelled' = 'scheduled') {
  return { range: { start: new Date(NOW.getTime() + startOffsetMs) }, status };
}

describe('requestBlockReason', () => {
  it('AC6: a future scheduled booking without an open request can be changed', () => {
    expect(requestBlockReason(booking(48 * HOUR), false, NOW)).toBeNull();
  });

  it('AC6: a booking starting exactly now has already started', () => {
    expect(requestBlockReason(booking(0), false, NOW)).toBe('Siivous on jo alkanut');
  });

  it('AC6: a booking that started earlier has already started', () => {
    expect(requestBlockReason(booking(-HOUR), false, NOW)).toBe('Siivous on jo alkanut');
  });

  it('AC6: a booking one millisecond in the future has not started', () => {
    expect(requestBlockReason(booking(1), false, NOW)).toBeNull();
  });

  it('AC6: a cancelled future booking is blocked as cancelled', () => {
    expect(requestBlockReason(booking(48 * HOUR, 'cancelled'), false, NOW)).toBe(
      'Varaus on peruttu',
    );
  });

  it('AC6: an open request blocks a future booking', () => {
    expect(requestBlockReason(booking(48 * HOUR), true, NOW)).toBe(
      'Varauksella on jo käsittelyssä oleva pyyntö',
    );
  });
});

describe('isOpenStatus', () => {
  it('AC6: new and awaiting_customer are open', () => {
    expect(isOpenStatus('new')).toBe(true);
    expect(isOpenStatus('awaiting_customer')).toBe(true);
  });

  it('AC6: closed requests (approved, rejected, cancelled) do not block', () => {
    expect(isOpenStatus('approved')).toBe(false);
    expect(isOpenStatus('rejected')).toBe(false);
    expect(isOpenStatus('cancelled')).toBe(false);
  });
});

describe('STATUS_LABELS', () => {
  it('AC7: every request status has its Finnish label', () => {
    const expected = {
      new: 'Käsittelyssä',
      awaiting_customer: 'Odottaa valintaasi',
      approved: 'Hyväksytty',
      rejected: 'Hylätty',
      cancelled: 'Peruttu',
    };
    for (const status of REQUEST_STATUSES) {
      expect(STATUS_LABELS[status]).toBe(expected[status]);
    }
  });
});

describe('describeRequest', () => {
  it('AC7: a move request shows the new time in Helsinki time', () => {
    const lines = describeRequest({
      requestedStart: new Date('2026-12-08T11:00:00Z'),
      requestedDurationMinutes: null,
      requestedTasks: null,
    });
    expect(lines).toEqual(['Uusi aika: ti 8.12.2026 klo 13.00']);
  });

  it('AC7: a scope request with only a new duration shows the duration in hours', () => {
    const lines = describeRequest({
      requestedStart: null,
      requestedDurationMinutes: 150,
      requestedTasks: null,
    });
    expect(lines).toEqual(['Uusi kesto: 2,5 h']);
  });

  it('AC7: a scope request with only new tasks shows Finnish task names', () => {
    const lines = describeRequest({
      requestedStart: null,
      requestedDurationMinutes: null,
      requestedTasks: ['perussiivous', 'keittiosiivous'],
    });
    expect(lines).toEqual(['Uudet tehtävät: Perussiivous, Keittiösiivous']);
  });

  it('AC7: a scope request with both shows both lines', () => {
    const lines = describeRequest({
      requestedStart: null,
      requestedDurationMinutes: 180,
      requestedTasks: ['ikkunanpesu'],
    });
    expect(lines).toEqual(['Uusi kesto: 3 h', 'Uudet tehtävät: Ikkunanpesu']);
  });
});

describe('changeRequestErrorMessage', () => {
  it('AC11: a unique violation means the booking already has an open request', () => {
    expect(changeRequestErrorMessage('23505')).toBe('Varauksella on jo käsittelyssä oleva pyyntö.');
  });

  it('AC11: an RLS refusal means the booking can no longer be changed', () => {
    expect(changeRequestErrorMessage('42501')).toBe('Tätä varausta ei voi enää muuttaa.');
  });

  it('AC11: any other code, null or undefined gives the generic message', () => {
    const generic = 'Pyynnön tallennus epäonnistui. Yritä uudelleen.';
    expect(changeRequestErrorMessage('23P01')).toBe(generic);
    expect(changeRequestErrorMessage(null)).toBe(generic);
    expect(changeRequestErrorMessage(undefined)).toBe(generic);
  });
});
