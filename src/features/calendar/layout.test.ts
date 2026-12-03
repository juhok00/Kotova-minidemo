import { describe, expect, it } from 'vitest';
import { helsinkiDateInput, helsinkiLocal } from '@/shared/time';
import {
  dayCounts,
  layoutDay,
  monthParam,
  monthStart,
  monthWeeks,
  shiftMonth,
  weekDays,
  type CalendarItem,
  type CalendarTone,
} from './index';

const at = (iso: string) => new Date(iso);
/** Helsinki noon of a 'yyyy-MM-dd' day: safely inside the day, also on DST days. */
const noon = (day: string) => helsinkiLocal(at(`${day}T10:00:00Z`), '12:00');
const dates = (days: Date[]) => days.map(helsinkiDateInput);
const isHelsinkiMidnight = (date: Date) =>
  helsinkiLocal(date, '00:00').getTime() === date.getTime();

let nextId = 0;
function item(day: string, from: string, to: string, tone: CalendarTone = 'shift'): CalendarItem {
  const base = noon(day);
  nextId += 1;
  return {
    id: `item-${nextId}`,
    tone,
    range: { start: helsinkiLocal(base, from), end: helsinkiLocal(base, to) },
    title: 'Kohde',
    subtitle: 'Siivooja',
    details: [],
    href: tone === 'reserve' ? null : '/tyonjohto/varaukset/x',
    workerId: 'w1',
  };
}

const WINDOW_HOURS = 15;
const pct = (hours: number) => (hours / WINDOW_HOURS) * 100;

describe('weekDays', () => {
  it('AC2: gives Monday to Sunday of the ISO week of a midweek day, each a Helsinki midnight', () => {
    const days = weekDays(noon('2026-12-02'));
    expect(dates(days)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
    expect(days.every(isHelsinkiMidnight)).toBe(true);
  });

  it('AC2: a Monday and the Sunday 23.30 of the same week give the same week', () => {
    const fromMonday = dates(weekDays(helsinkiLocal(noon('2026-11-30'), '00:00')));
    const fromSundayNight = dates(weekDays(helsinkiLocal(noon('2026-12-06'), '23:30')));
    expect(fromSundayNight).toEqual(fromMonday);
    expect(fromMonday[0]).toBe('2026-11-30');
  });

  it('AC2: DST weeks (spring and autumn) give seven distinct Helsinki midnights', () => {
    for (const [day, monday, sunday] of [
      ['2026-03-26', '2026-03-23', '2026-03-29'],
      ['2026-03-31', '2026-03-30', '2026-04-05'],
      ['2026-10-22', '2026-10-19', '2026-10-25'],
      ['2026-10-27', '2026-10-26', '2026-11-01'],
    ]) {
      const days = weekDays(noon(day));
      const names = dates(days);
      expect(names[0]).toBe(monday);
      expect(names[6]).toBe(sunday);
      expect(new Set(names).size).toBe(7);
      expect(days.every(isHelsinkiMidnight)).toBe(true);
    }
  });
});

describe('monthStart, monthParam, shiftMonth', () => {
  const fallback = noon('2026-12-02');

  it('AC7: a valid yyyy-MM gives the first day of that month at Helsinki midnight', () => {
    const first = monthStart('2026-06', fallback);
    expect(helsinkiDateInput(first)).toBe('2026-06-01');
    expect(isHelsinkiMidnight(first)).toBe(true);
    expect(monthParam(first)).toBe('2026-06');
  });

  it('AC7: invalid values fall back to the first day of the fallback month', () => {
    for (const value of [
      '2026-13',
      '2026-00',
      'abc',
      '2026-6',
      '2026-06-01',
      undefined,
      ['2026-06'],
    ]) {
      const first = monthStart(value, fallback);
      expect(helsinkiDateInput(first)).toBe('2026-12-01');
      expect(isHelsinkiMidnight(first)).toBe(true);
    }
  });

  it('AC7: month links move one month, also across the year edge', () => {
    const december = monthStart('2026-12', fallback);
    expect(monthParam(shiftMonth(december, 1))).toBe('2027-01');
    expect(monthParam(shiftMonth(december, -1))).toBe('2026-11');
    const january = monthStart('2027-01', fallback);
    expect(monthParam(shiftMonth(january, -1))).toBe('2026-12');
    expect(helsinkiDateInput(shiftMonth(january, -1))).toBe('2026-12-01');
  });
});

describe('monthWeeks', () => {
  const weeksOf = (month: string) => dates(monthWeeks(monthStart(month, noon('2026-12-02'))));

  it('AC2: a month starting on Monday and ending on Sunday starts with its first day, no extra week', () => {
    // June 2026: Monday 1.6. to Tuesday 30.6.
    expect(weeksOf('2026-06')).toEqual([
      '2026-06-01',
      '2026-06-08',
      '2026-06-15',
      '2026-06-22',
      '2026-06-29',
    ]);
    // May 2026 ends on Sunday 31.5.: the week of 1.6. is not included.
    expect(weeksOf('2026-05').at(-1)).toBe('2026-05-25');
  });

  it('AC2: a month spanning six weeks gives six Mondays', () => {
    // August 2026: Saturday 1.8. to Monday 31.8.
    expect(weeksOf('2026-08')).toEqual([
      '2026-07-27',
      '2026-08-03',
      '2026-08-10',
      '2026-08-17',
      '2026-08-24',
      '2026-08-31',
    ]);
  });

  it('AC2: a DST month gives Mondays at Helsinki midnight on both sides of the change', () => {
    // March 2026: Sunday 1.3. to Tuesday 31.3., DST starts on Sunday 29.3.
    const weeks = monthWeeks(monthStart('2026-03', noon('2026-12-02')));
    expect(dates(weeks)).toEqual([
      '2026-02-23',
      '2026-03-02',
      '2026-03-09',
      '2026-03-16',
      '2026-03-23',
      '2026-03-30',
    ]);
    expect(weeks.every(isHelsinkiMidnight)).toBe(true);
  });
});

describe('layoutDay', () => {
  const DAY = '2026-12-03';

  it('AC3: places 8.00 - 10.30 at the right top and height with full width', () => {
    const [placed] = layoutDay([item(DAY, '08:00', '10:30')], noon(DAY));
    expect(placed.topPercent).toBeCloseTo(pct(1));
    expect(placed.heightPercent).toBeCloseTo(pct(2.5));
    expect(placed.leftPercent).toBe(0);
    expect(placed.widthPercent).toBe(100);
  });

  it('AC3: the placement is the same on the DST spring day', () => {
    const [placed] = layoutDay([item('2026-03-29', '08:00', '10:30')], noon('2026-03-29'));
    expect(placed.topPercent).toBeCloseTo(pct(1));
    expect(placed.heightPercent).toBeCloseTo(pct(2.5));
  });

  it('AC3: clips items crossing 07:00 and 22:00 to the window', () => {
    const placed = layoutDay([item(DAY, '05:00', '08:00'), item(DAY, '21:00', '23:30')], noon(DAY));
    const early = placed.find((p) => p.topPercent === 0);
    expect(early?.heightPercent).toBeCloseTo(pct(1));
    const late = placed.find((p) => p.topPercent > 50);
    expect(late?.topPercent).toBeCloseTo(pct(14));
    expect(late?.heightPercent).toBeCloseTo(pct(1));
    // Clipped items do not overlap each other, so both keep full width.
    expect(placed.every((p) => p.widthPercent === 100)).toBe(true);
  });

  it('AC3: drops items outside the window and items of other days', () => {
    const placed = layoutDay(
      [
        item(DAY, '05:00', '07:00'),
        item(DAY, '22:00', '23:00'),
        item('2026-12-04', '08:00', '10:00'),
        item(DAY, '12:00', '13:00'),
      ],
      noon(DAY),
    );
    expect(placed).toHaveLength(1);
    expect(placed[0].topPercent).toBeCloseTo(pct(5));
  });

  it('AC3: two overlapping items get half width in different lanes', () => {
    const placed = layoutDay([item(DAY, '08:00', '10:00'), item(DAY, '09:00', '11:00')], noon(DAY));
    expect(placed.map((p) => p.widthPercent)).toEqual([50, 50]);
    expect(placed.map((p) => p.leftPercent).sort((a, b) => a - b)).toEqual([0, 50]);
  });

  it('AC3: three overlapping items get a third each in three lanes', () => {
    const placed = layoutDay(
      [item(DAY, '08:00', '12:00'), item(DAY, '09:00', '11:00'), item(DAY, '10:00', '13:00')],
      noon(DAY),
    );
    for (const p of placed) expect(p.widthPercent).toBeCloseTo(100 / 3);
    const lefts = placed.map((p) => p.leftPercent).sort((a, b) => a - b);
    expect(lefts[0]).toBeCloseTo(0);
    expect(lefts[1]).toBeCloseTo(100 / 3);
    expect(lefts[2]).toBeCloseTo(200 / 3);
  });

  it('AC3: touching items and items after an overlap keep full width', () => {
    const placed = layoutDay(
      [
        item(DAY, '08:00', '10:00'),
        item(DAY, '10:00', '12:00'),
        item(DAY, '13:00', '15:00'),
        item(DAY, '14:00', '16:00'),
        item(DAY, '17:00', '18:00'),
      ],
      noon(DAY),
    );
    const widthAt = (hoursFrom7: number) =>
      placed
        .filter((p) => Math.abs(p.topPercent - pct(hoursFrom7)) < 0.001)
        .map((p) => p.widthPercent);
    expect(widthAt(1)).toEqual([100]);
    expect(widthAt(3)).toEqual([100]);
    expect(widthAt(6)).toEqual([50]);
    expect(widthAt(7)).toEqual([50]);
    expect(widthAt(10)).toEqual([100]);
  });

  it('AC3: an item touching the end of an overlap is not squeezed into it', () => {
    const placed = layoutDay(
      [item(DAY, '08:00', '10:00'), item(DAY, '09:00', '10:00'), item(DAY, '10:00', '12:00')],
      noon(DAY),
    );
    const after = placed.find((p) => Math.abs(p.topPercent - pct(3)) < 0.001);
    expect(after?.widthPercent).toBe(100);
  });

  it('AC3: a reserve slot stays full width, comes first and does not squeeze shifts', () => {
    const reserve = item(DAY, '07:00', '16:00', 'reserve');
    const placed = layoutDay(
      [item(DAY, '08:00', '10:00'), reserve, item(DAY, '12:00', '13:00', 'request')],
      noon(DAY),
    );
    expect(placed[0].id).toBe(reserve.id);
    expect(placed[0]).toMatchObject({ leftPercent: 0, widthPercent: 100 });
    expect(placed.every((p) => p.widthPercent === 100)).toBe(true);
  });
});

describe('dayCounts', () => {
  it('AC7: counts shifts, requests (incl. no fit) and no-fit requests of that day only', () => {
    const DAY = '2026-12-03';
    const items = [
      item(DAY, '08:00', '10:00', 'shift'),
      item(DAY, '11:00', '12:00', 'shift'),
      item(DAY, '09:00', '10:00', 'request'),
      item(DAY, '13:00', '14:00', 'nofit'),
      item(DAY, '07:00', '16:00', 'reserve'),
      item('2026-12-04', '08:00', '10:00', 'shift'),
      item('2026-12-04', '08:00', '10:00', 'nofit'),
      item(DAY, '22:00', '23:00', 'shift'),
    ];
    expect(dayCounts(items, noon(DAY))).toEqual({ shifts: 2, requests: 2, noFit: 1 });
    expect(dayCounts(items, noon('2026-12-05'))).toEqual({ shifts: 0, requests: 0, noFit: 0 });
  });
});
