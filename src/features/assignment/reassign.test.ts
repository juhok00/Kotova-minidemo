// Changing a regular visit's cleaner from a date (plan 013, AC4 and the AC13 refusal message).
import { describe, expect, it } from 'vitest';
import { at, range, worker } from '@/features/matching/__tests__/fixtures';
import {
  REASSIGN_MESSAGES,
  parseReassignInput,
  planReassignment,
  reassignErrorMessage,
  type VisitBooking,
} from './reassign';

const SITE = { id: 'S1', area: 'Keskusta', requiredQualifications: [] };

/** A Tuesday 9.00 to 12.00 Helsinki (UTC+2) visit. */
function visit(
  id: string,
  day: string,
  status: VisitBooking['status'] = 'scheduled',
): VisitBooking {
  return {
    id,
    range: range(`${day}T09:00:00+02:00`, `${day}T12:00:00+02:00`),
    tasks: ['perussiivous'],
    status,
  };
}

const BOOKINGS = [
  visit('b01', '2026-12-01'),
  visit('b08', '2026-12-08'),
  visit('b15', '2026-12-15'),
  visit('b22', '2026-12-22'),
  visit('b29', '2026-12-29', 'cancelled'),
];

const plan = (overrides: Partial<Parameters<typeof planReassignment>[0]> = {}) =>
  planReassignment({
    bookings: BOOKINGS,
    site: SITE,
    fromDate: '2026-12-08',
    workerId: 'new',
    workers: [worker({ id: 'new' })],
    now: at('2026-11-30T08:00:00+02:00'),
    ...overrides,
  });

describe('planReassignment', () => {
  it('AC4: moves every upcoming booking from the date when the new cleaner fits all of them', () => {
    expect(plan()).toEqual({ move: ['b08', 'b15', 'b22'], keep: [] });
  });

  it('AC4: keeps a booking the new cleaner cannot take, with the first violation as reason', () => {
    const onHoliday = worker({
      id: 'new',
      absences: [
        { range: range('2026-12-22T00:00:00+02:00', '2026-12-23T00:00:00+02:00'), reason: 'loma' },
      ],
    });
    expect(plan({ workers: [onHoliday] })).toEqual({
      move: ['b08', 'b15'],
      keep: [{ bookingId: 'b22', start: at('2026-12-22T09:00:00+02:00'), reason: 'Poissa: loma' }],
    });
  });

  it('AC4: leaves out a booking that has already started', () => {
    // 9.30 on 8.12.: the 8.12. visit started at 9.00.
    expect(plan({ now: at('2026-12-08T09:30:00+02:00') })).toEqual({
      move: ['b15', 'b22'],
      keep: [],
    });
  });

  it('AC4: a from-date in the middle leaves the earlier bookings out', () => {
    expect(plan({ fromDate: '2026-12-16' })).toEqual({ move: ['b22'], keep: [] });
  });

  it('AC4: a cleaner who is not in the list moves nothing', () => {
    const result = plan({ workers: [worker({ id: 'someone-else' })] });
    expect(result.move).toEqual([]);
  });
});

describe('reassign input and messages', () => {
  const ID = '00000000-0000-4000-8000-000000000001';

  it('AC13: the nothing_movable refusal keeps the regular cleaner, in Finnish', () => {
    expect(reassignErrorMessage('nothing_movable')).toBe(
      'Uusi siivooja ei sovi yhteenkään tulevaan käyntiin, joten vakiosiivooja pysyy ennallaan.',
    );
    expect(reassignErrorMessage('worker_not_found')).toBe(REASSIGN_MESSAGES.not_found);
    expect(reassignErrorMessage('something_else')).toBe(REASSIGN_MESSAGES.unknown);
  });

  it('AC13: the from-date may be today but not in the past', () => {
    expect(parseReassignInput(ID, '2026-12-03', '2026-12-03')).toEqual({
      ok: true,
      workerId: ID,
      fromDate: '2026-12-03',
    });
    expect(parseReassignInput(ID, '2026-12-02', '2026-12-03')).toEqual({
      ok: false,
      error: 'invalid_date',
    });
    expect(parseReassignInput(ID, '2026-02-30', '2026-01-01')).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(parseReassignInput('', '2026-12-10', '2026-12-03')).toEqual({
      ok: false,
      error: 'invalid',
    });
  });
});
