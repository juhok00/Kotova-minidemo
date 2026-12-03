import { describe, expect, it } from 'vitest';
import {
  addHelsinkiDays,
  formatHelsinkiClock,
  formatHelsinkiDateTime,
  helsinkiDateInput,
  helsinkiDateTimeFromInput,
  helsinkiLocal,
  isoWeekRangeInHelsinki,
  isoWeekdayInHelsinki,
  isoWeekNumberInHelsinki,
} from './index';

const at = (iso: string) => new Date(iso);
const HOUR = 3_600_000;

describe('helsinkiLocal', () => {
  it('gives the instant for a wall-clock time in winter (UTC+2) and summer (UTC+3)', () => {
    expect(helsinkiLocal(at('2026-12-02T12:00:00Z'), '09:30')).toEqual(at('2026-12-02T07:30:00Z'));
    expect(helsinkiLocal(at('2026-06-10T12:00:00Z'), '09:30')).toEqual(at('2026-06-10T06:30:00Z'));
  });

  it('uses the Helsinki calendar day, not the UTC day', () => {
    // 2026-12-02 23:30 UTC is already Thursday 2026-12-03 01:30 in Helsinki.
    expect(helsinkiLocal(at('2026-12-02T23:30:00Z'), '08:00')).toEqual(at('2026-12-03T06:00:00Z'));
  });

  it("treats '24:00' as the next local midnight", () => {
    expect(helsinkiLocal(at('2026-12-02T12:00:00Z'), '24:00')).toEqual(at('2026-12-02T22:00:00Z'));
  });
});

describe('addHelsinkiDays', () => {
  it('keeps the local clock across the March DST change (23 h day)', () => {
    // Saturday 2026-03-28 10:00 (UTC+2) to Sunday 2026-03-29 10:00 (UTC+3).
    const result = addHelsinkiDays(at('2026-03-28T08:00:00Z'), 1);
    expect(result).toEqual(at('2026-03-29T07:00:00Z'));
  });

  it('keeps the local clock across the October DST change (25 h day)', () => {
    // Saturday 2026-10-24 10:00 (UTC+3) to Sunday 2026-10-25 10:00 (UTC+2).
    const result = addHelsinkiDays(at('2026-10-24T07:00:00Z'), 1);
    expect(result).toEqual(at('2026-10-25T08:00:00Z'));
  });

  it('goes backwards with a negative number of days', () => {
    expect(addHelsinkiDays(at('2026-12-02T08:00:00Z'), -3)).toEqual(at('2026-11-29T08:00:00Z'));
  });
});

describe('isoWeekdayInHelsinki', () => {
  it('returns 7 for Sunday late evening and 1 for Monday just after midnight (Helsinki)', () => {
    expect(isoWeekdayInHelsinki(at('2026-12-06T21:30:00Z'))).toBe(7); // Sun 23.30
    expect(isoWeekdayInHelsinki(at('2026-12-06T22:30:00Z'))).toBe(1); // Mon 00.30, UTC still Sun
  });
});

describe('isoWeekRangeInHelsinki', () => {
  it('returns Monday 00.00 to next Monday 00.00 Helsinki for any instant in the week', () => {
    const expected = { start: at('2026-11-29T22:00:00Z'), end: at('2026-12-06T22:00:00Z') };
    expect(isoWeekRangeInHelsinki(at('2026-11-29T22:00:00Z'))).toEqual(expected); // Mon 00.00
    expect(isoWeekRangeInHelsinki(at('2026-12-02T10:00:00Z'))).toEqual(expected);
    expect(isoWeekRangeInHelsinki(at('2026-12-06T21:59:00Z'))).toEqual(expected); // Sun 23.59
  });

  it('handles the DST weeks (167 h in March, 169 h in October)', () => {
    const march = isoWeekRangeInHelsinki(at('2026-03-29T12:00:00Z'));
    expect(march).toEqual({ start: at('2026-03-22T22:00:00Z'), end: at('2026-03-29T21:00:00Z') });
    expect(march.end.getTime() - march.start.getTime()).toBe(167 * HOUR);

    const october = isoWeekRangeInHelsinki(at('2026-10-25T12:00:00Z'));
    expect(october).toEqual({
      start: at('2026-10-18T21:00:00Z'),
      end: at('2026-10-25T22:00:00Z'),
    });
    expect(october.end.getTime() - october.start.getTime()).toBe(169 * HOUR);
  });
});

describe('formatHelsinkiClock', () => {
  it('formats Helsinki time as H.mm without a leading zero', () => {
    expect(formatHelsinkiClock(at('2026-12-02T07:45:00Z'))).toBe('9.45');
    expect(formatHelsinkiClock(at('2026-06-10T10:00:00Z'))).toBe('13.00');
  });
});

describe('formatHelsinkiDateTime', () => {
  it('AC13: winter time gives the Finnish weekday, d.M.yyyy and klo H.mm', () => {
    expect(formatHelsinkiDateTime(at('2026-12-08T07:00:00Z'))).toBe('ti 8.12.2026 klo 9.00');
  });

  it('AC13: summer time is UTC+3', () => {
    expect(formatHelsinkiDateTime(at('2026-06-10T06:05:00Z'))).toBe('ke 10.6.2026 klo 9.05');
  });

  it('AC13: both sides of the spring DST change', () => {
    // Saturday 27.3.2027 is UTC+2, Sunday 28.3.2027 after 03:00 is UTC+3.
    expect(formatHelsinkiDateTime(at('2027-03-27T07:00:00Z'))).toBe('la 27.3.2027 klo 9.00');
    expect(formatHelsinkiDateTime(at('2027-03-28T07:00:00Z'))).toBe('su 28.3.2027 klo 10.00');
  });

  it('AC13: both sides of the autumn DST change', () => {
    expect(formatHelsinkiDateTime(at('2027-10-30T07:00:00Z'))).toBe('la 30.10.2027 klo 10.00');
    expect(formatHelsinkiDateTime(at('2027-10-31T07:00:00Z'))).toBe('su 31.10.2027 klo 9.00');
  });

  it('AC13: Helsinki midnight is the next day even though UTC is still the previous day', () => {
    expect(formatHelsinkiDateTime(at('2026-12-31T22:00:00Z'))).toBe('pe 1.1.2027 klo 0.00');
  });
});

describe('helsinkiDateInput', () => {
  it('AC8: gives the Helsinki calendar date as yyyy-MM-dd with zero padding', () => {
    expect(helsinkiDateInput(at('2026-03-05T10:00:00Z'))).toBe('2026-03-05');
    expect(helsinkiDateInput(at('2026-12-31T22:30:00Z'))).toBe('2027-01-01');
  });
});

describe('helsinkiDateTimeFromInput', () => {
  it('AC8: converts a Helsinki date and clock to the instant in winter and summer', () => {
    expect(helsinkiDateTimeFromInput('2026-12-10', '09:00')).toEqual(at('2026-12-10T07:00:00Z'));
    expect(helsinkiDateTimeFromInput('2026-06-10', '09:00')).toEqual(at('2026-06-10T06:00:00Z'));
  });

  it('AC8: returns null for a date that does not exist or is malformed', () => {
    expect(helsinkiDateTimeFromInput('2026-02-30', '09:00')).toBeNull();
    expect(helsinkiDateTimeFromInput('2026-13-01', '09:00')).toBeNull();
    expect(helsinkiDateTimeFromInput('10.12.2026', '09:00')).toBeNull();
  });
});

describe('isoWeekNumberInHelsinki (009)', () => {
  it('AC4 (009): gives the ISO week of the Helsinki day', () => {
    expect(isoWeekNumberInHelsinki(at('2026-11-30T10:00:00Z'))).toBe(49);
    expect(isoWeekNumberInHelsinki(at('2026-12-06T10:00:00Z'))).toBe(49);
  });

  it('AC4 (009): uses the Helsinki day, not UTC, around midnight', () => {
    // Monday 7.12. 00.30 in Helsinki is still Sunday 22.30 in UTC.
    expect(isoWeekNumberInHelsinki(at('2026-12-06T22:30:00Z'))).toBe(50);
    // Sunday 6.12. 23.30 in Helsinki.
    expect(isoWeekNumberInHelsinki(at('2026-12-06T21:30:00Z'))).toBe(49);
  });

  it('AC4 (009): Friday 1.1.2027 belongs to week 53 of 2026', () => {
    expect(isoWeekNumberInHelsinki(at('2027-01-01T10:00:00Z'))).toBe(53);
    expect(isoWeekNumberInHelsinki(at('2027-01-04T10:00:00Z'))).toBe(1);
  });
});
