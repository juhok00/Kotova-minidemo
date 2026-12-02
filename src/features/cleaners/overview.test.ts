// Cleaners page and day shift list (plan 008, AC5 and AC7).
import { describe, expect, it } from 'vitest';
import type { WorkerData, WorkerShift } from '@/features/matching';
import { cleanerOverview, shiftsOn } from './overview';

// Wednesday 2026-12-02 12:00 Helsinki. Its ISO week is Mon 30.11. 00:00 to Mon 7.12. 00:00.
const NOW = new Date('2026-12-02T12:00:00+02:00');

const shift = (id: string, startIso: string, endIso: string): WorkerShift => ({
  bookingId: id,
  siteId: `site-${id}`,
  area: 'Keskusta',
  range: { start: new Date(startIso), end: new Date(endIso) },
});

function worker(id: string, shifts: WorkerShift[], contractMinutesPerWeek = 2250): WorkerData {
  return {
    id,
    name: id,
    skills: ['perus'],
    qualifications: [],
    contractMinutesPerWeek,
    availability: [],
    reserveSlots: [],
    absences: [],
    shifts,
  };
}

const AFTERNOON = shift('afternoon', '2026-12-02T14:00:00+02:00', '2026-12-02T16:00:00+02:00');
const MORNING = shift('morning', '2026-12-02T08:00:00+02:00', '2026-12-02T10:00:00+02:00');
const WEEK_SHIFTS = [
  // previous week, not counted
  shift('last-week', '2026-11-25T08:00:00+02:00', '2026-11-25T12:00:00+02:00'),
  // Sun 29.11. 23.00 to Mon 30.11. 0.30: 30 min fall in this week
  shift('into-week', '2026-11-29T23:00:00+02:00', '2026-11-30T00:30:00+02:00'),
  // Sun 6.12. 22.00 to Mon 7.12. 2.00: 120 min fall in this week
  shift('out-of-week', '2026-12-06T22:00:00+02:00', '2026-12-07T02:00:00+02:00'),
  AFTERNOON,
  MORNING,
];
// 30 + 120 + 120 + 120
const WEEK_MINUTES = 390;

describe('AC7: cleanerOverview', () => {
  it('AC7: week minutes count only the ISO week of now, clipped at both Sunday midnights', () => {
    expect(cleanerOverview(worker('w', WEEK_SHIFTS), NOW).weekMinutes).toBe(WEEK_MINUTES);
  });

  it("AC7: today holds only today's shifts, sorted by start", () => {
    const today = cleanerOverview(worker('w', WEEK_SHIFTS), NOW).today;

    expect(today.map((s) => s.bookingId)).toEqual(['morning', 'afternoon']);
  });

  it('AC7: overContract is true above a non-zero contract and false at exactly the contract', () => {
    expect(cleanerOverview(worker('w', WEEK_SHIFTS, WEEK_MINUTES - 1), NOW).overContract).toBe(
      true,
    );
    expect(cleanerOverview(worker('w', WEEK_SHIFTS, WEEK_MINUTES), NOW).overContract).toBe(false);
  });

  it('AC7: a zero contract is zeroHour and never overContract, even with hours', () => {
    const overview = cleanerOverview(worker('w', WEEK_SHIFTS, 0), NOW);

    expect(overview).toMatchObject({ zeroHour: true, overContract: false });
    expect(overview.weekMinutes).toBe(WEEK_MINUTES);
    expect(cleanerOverview(worker('w', WEEK_SHIFTS), NOW).zeroHour).toBe(false);
  });

  it('AC7: no shifts gives 0 minutes and an empty today', () => {
    expect(cleanerOverview(worker('w', []), NOW)).toMatchObject({
      weekMinutes: 0,
      today: [],
      overContract: false,
    });
  });
});

describe('AC5: shiftsOn', () => {
  const workers = [
    worker('Bea', [
      shift('bea-8', '2026-12-02T08:00:00+02:00', '2026-12-02T10:00:00+02:00'),
      // 0.30 Helsinki is still 1.12. in UTC: it belongs to Helsinki 2.12.
      shift('bea-0030', '2026-12-02T00:30:00+02:00', '2026-12-02T02:00:00+02:00'),
      // 0.30 on 3.12. Helsinki is still 2.12. in UTC: not on 2.12.
      shift('bea-next', '2026-12-03T00:30:00+02:00', '2026-12-03T02:00:00+02:00'),
    ]),
    worker('Aino', [
      shift('aino-8', '2026-12-02T08:00:00+02:00', '2026-12-02T09:00:00+02:00'),
      // started the day before, ends on 2.12.: not listed
      shift('aino-overnight', '2026-12-01T22:00:00+02:00', '2026-12-02T01:00:00+02:00'),
    ]),
  ];

  it('AC5: lists shifts starting on the Helsinki day, by start then cleaner name', () => {
    const shifts = shiftsOn(workers, NOW);

    expect(shifts.map((s) => [s.bookingId, s.workerId, s.workerName])).toEqual([
      ['bea-0030', 'Bea', 'Bea'],
      ['aino-8', 'Aino', 'Aino'],
      ['bea-8', 'Bea', 'Bea'],
    ]);
  });

  it('AC5: a day without shifts gives an empty list', () => {
    expect(shiftsOn(workers, new Date('2026-12-10T12:00:00+02:00'))).toEqual([]);
    expect(shiftsOn([], NOW)).toEqual([]);
  });
});
