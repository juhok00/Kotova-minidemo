import { describe, expect, it } from 'vitest';
import { timelineItemLabel, timelineLayout, type TimelineItem } from './timeline';

// Instants carry an explicit Helsinki offset (+02:00 winter, +03:00 summer) so the expected
// values do not depend on the time helpers under test. The window is 06:00 to 23:00 = 17 h.
const at = (iso: string): Date => new Date(iso);
const WINDOW_HOURS = 17;
const percent = (hoursFromSix: number): number => (hoursFromSix / WINDOW_HOURS) * 100;

function shiftItem(
  startIso: string,
  endIso: string,
  siteName = 'Ravintola Esimerkki',
): TimelineItem {
  return {
    kind: 'shift',
    range: { start: at(startIso), end: at(endIso) },
    bookingId: 'b1',
    siteName,
  };
}

const WINTER_DAY = at('2026-12-02T12:00:00+02:00');

describe('timelineLayout', () => {
  it('AC4: positions an item inside the 06:00 to 23:00 Helsinki window', () => {
    const [item] = timelineLayout(
      [shiftItem('2026-12-02T09:00:00+02:00', '2026-12-02T12:00:00+02:00')],
      WINTER_DAY,
    );

    expect(item.leftPercent).toBeCloseTo(percent(3));
    expect(item.widthPercent).toBeCloseTo(percent(3));
  });

  it('AC4: clips an item that crosses 06:00 to start at the window edge', () => {
    const [item] = timelineLayout(
      [shiftItem('2026-12-02T05:00:00+02:00', '2026-12-02T08:00:00+02:00')],
      WINTER_DAY,
    );

    expect(item.leftPercent).toBeCloseTo(0);
    expect(item.widthPercent).toBeCloseTo(percent(2));
  });

  it('AC4: clips an item that crosses 23:00 to end at the window edge', () => {
    const [item] = timelineLayout(
      [shiftItem('2026-12-02T21:00:00+02:00', '2026-12-03T01:00:00+02:00')],
      WINTER_DAY,
    );

    expect(item.leftPercent).toBeCloseTo(percent(15));
    expect(item.leftPercent + item.widthPercent).toBeCloseTo(100);
  });

  it('AC4: drops items fully before 06:00 or after 23:00', () => {
    const layout = timelineLayout(
      [
        shiftItem('2026-12-02T03:00:00+02:00', '2026-12-02T06:00:00+02:00'),
        shiftItem('2026-12-02T23:00:00+02:00', '2026-12-03T02:00:00+02:00'),
        shiftItem('2026-12-03T09:00:00+02:00', '2026-12-03T12:00:00+02:00'),
      ],
      WINTER_DAY,
    );

    expect(layout).toEqual([]);
  });

  it('AC4: zero items gives an empty layout', () => {
    expect(timelineLayout([], WINTER_DAY)).toEqual([]);
  });

  it('AC4: on the spring DST day the window is still 06:00 to 23:00 local time', () => {
    // 2026-03-29: clocks go from 03:00 to 04:00, so 06:00 local is already +03:00.
    const day = at('2026-03-29T12:00:00+03:00');
    const layout = timelineLayout(
      [
        shiftItem('2026-03-29T12:00:00+03:00', '2026-03-29T15:00:00+03:00'),
        shiftItem('2026-03-29T20:00:00+03:00', '2026-03-29T23:30:00+03:00'),
      ],
      day,
    );

    expect(layout[0].leftPercent).toBeCloseTo(percent(6));
    expect(layout[0].widthPercent).toBeCloseTo(percent(3));
    expect(layout[1].leftPercent + layout[1].widthPercent).toBeCloseTo(100);
  });

  it('AC4: on the autumn DST day the window is still 06:00 to 23:00 local time', () => {
    // 2026-10-25: clocks go from 04:00 back to 03:00, so 06:00 local is +02:00.
    const day = at('2026-10-25T12:00:00+02:00');
    const [item] = timelineLayout(
      [shiftItem('2026-10-25T06:00:00+02:00', '2026-10-25T09:00:00+02:00')],
      day,
    );

    expect(item.leftPercent).toBeCloseTo(0);
    expect(item.widthPercent).toBeCloseTo(percent(3));
  });
});

describe('timelineItemLabel', () => {
  it('AC3: a shift shows the site, start clock and duration', () => {
    const label = timelineItemLabel(
      shiftItem('2026-12-02T09:00:00+02:00', '2026-12-02T12:00:00+02:00'),
    );

    expect(label).toBe('Ravintola Esimerkki, klo 9.00, 3 h');
  });

  it('AC3: a reserve slot says "Reservissä"', () => {
    const item: TimelineItem = {
      kind: 'reserve',
      range: { start: at('2026-12-02T08:00:00+02:00'), end: at('2026-12-02T16:00:00+02:00') },
    };

    expect(timelineItemLabel(item)).toMatch(/^Reservissä/);
  });

  it('AC3: an absence says "Poissa: <syy>"', () => {
    const item: TimelineItem = {
      kind: 'absence',
      range: { start: at('2026-12-02T00:00:00+02:00'), end: at('2026-12-03T00:00:00+02:00') },
      reason: 'Sairausloma',
    };

    expect(timelineItemLabel(item)).toBe('Poissa: Sairausloma');
  });
});
