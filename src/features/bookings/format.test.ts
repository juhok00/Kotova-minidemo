// Time ranges with their length (plan 008, AC4).
import { describe, expect, it } from 'vitest';
import { formatDurationLong, formatTimeRange } from './format';

const range = (startIso: string, endIso: string) => ({
  start: new Date(startIso),
  end: new Date(endIso),
});

describe('AC4: formatTimeRange', () => {
  it('AC4: hours and minutes', () => {
    expect(formatTimeRange(range('2026-12-02T08:00:00+02:00', '2026-12-02T10:30:00+02:00'))).toBe(
      '8.00 - 10.30 (2 h 30 min)',
    );
  });

  it('AC4: exact hours', () => {
    expect(formatTimeRange(range('2026-12-02T13:00:00+02:00', '2026-12-02T16:00:00+02:00'))).toBe(
      '13.00 - 16.00 (3 h)',
    );
  });

  it('AC4: under an hour', () => {
    expect(formatTimeRange(range('2026-12-02T08:00:00+02:00', '2026-12-02T08:45:00+02:00'))).toBe(
      '8.00 - 8.45 (45 min)',
    );
  });

  it('AC4: a range ending the next Helsinki day shows that day', () => {
    // Monday 30.11. 22.00 to Tuesday 1.12. 2.00
    expect(formatTimeRange(range('2026-11-30T22:00:00+02:00', '2026-12-01T02:00:00+02:00'))).toBe(
      '22.00 - ti 1.12. 2.00 (4 h)',
    );
  });

  it('AC4: across the spring DST change the length is the real elapsed time', () => {
    // Sunday 28.3.2027: clocks jump from 3.00 to 4.00, so 1.00 to 5.00 local is 3 h.
    expect(formatTimeRange(range('2027-03-28T01:00:00+02:00', '2027-03-28T05:00:00+03:00'))).toBe(
      '1.00 - 5.00 (3 h)',
    );
  });

  it('AC4: across the autumn DST change the length is the real elapsed time', () => {
    // Sunday 31.10.2027: clocks go back from 4.00 to 3.00, so 1.00 to 5.00 local is 5 h.
    expect(formatTimeRange(range('2027-10-31T01:00:00+03:00', '2027-10-31T05:00:00+02:00'))).toBe(
      '1.00 - 5.00 (5 h)',
    );
  });
});

describe('AC4: formatDurationLong', () => {
  it('AC4: hours with minutes, whole hours, and minutes only', () => {
    expect(formatDurationLong(150)).toBe('2 h 30 min');
    expect(formatDurationLong(120)).toBe('2 h');
    expect(formatDurationLong(45)).toBe('45 min');
  });
});
