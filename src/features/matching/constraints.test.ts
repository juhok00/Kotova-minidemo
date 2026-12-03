// Hard constraints (AC4 to AC8), checked through the public rankCandidates API.
import { describe, expect, it } from 'vitest';
import { rankCandidates, type MatchRequest, type WorkerData } from './index';
import { range, request, shift, worker } from './__tests__/fixtures';

/** Ranks one worker and returns their candidate entry with its violations ([] when eligible). */
function check(req: MatchRequest, w: WorkerData) {
  const result = rankCandidates(req, [w]);
  const eligible = result.eligible.find((c) => c.workerId === w.id);
  if (eligible) return { ...eligible, violations: [] as const, eligible: true };
  const near = result.nearMatches.find((c) => c.workerId === w.id);
  if (!near) throw new Error(`worker ${w.id} missing from the result`);
  return { ...near, eligible: false };
}

const codes = (req: MatchRequest, w: WorkerData) => check(req, w).violations.map((v) => v.code);

// The default request is Wednesday 2026-12-02 10:00 to 13:00 Helsinki (UTC+2).
describe('AC4: availability and absences', () => {
  const wed = (startLocal: string, endLocal: string) => [{ isoWeekday: 3, startLocal, endLocal }];

  it('AC4: a range exactly filling a weekly window passes', () => {
    expect(codes(request(), worker({ id: 'w', availability: wed('10:00', '13:00') }))).toEqual([]);
  });

  it('AC4: one minute past the window end fails with unavailable (overridable)', () => {
    const result = check(request(), worker({ id: 'w', availability: wed('10:00', '12:59') }));
    expect(result.violations).toEqual([
      { code: 'unavailable', overridable: true, text: 'Ei työaikaa tähän aikaan eikä varalla' },
    ]);
  });

  it('AC4: one minute before the window start fails', () => {
    expect(codes(request(), worker({ id: 'w', availability: wed('10:01', '18:00') }))).toEqual([
      'unavailable',
    ]);
  });

  it('AC4: a window on another weekday does not count', () => {
    const availability = [{ isoWeekday: 2, startLocal: '00:00', endLocal: '24:00' }];
    expect(codes(request(), worker({ id: 'w', availability }))).toEqual(['unavailable']);
  });

  it.each([
    ['March DST Sunday', '2026-03-29T10:00:00+03:00', '2026-03-29T13:00:00+03:00', 7],
    ['Monday after March DST', '2026-03-30T10:00:00+03:00', '2026-03-30T13:00:00+03:00', 1],
    ['October DST Sunday', '2026-10-25T10:00:00+02:00', '2026-10-25T13:00:00+02:00', 7],
    ['Monday after October DST', '2026-10-26T10:00:00+02:00', '2026-10-26T13:00:00+02:00', 1],
  ])('AC4: uses Helsinki local time in the DST week (%s)', (_label, start, end, isoWeekday) => {
    const req = request({ range: range(start, end), now: new Date('2026-01-01T00:00:00Z') });
    const window = (endLocal: string) => [{ isoWeekday, startLocal: '10:00', endLocal }];
    expect(codes(req, worker({ id: 'w', availability: window('13:00') }))).toEqual([]);
    expect(codes(req, worker({ id: 'w', availability: window('12:59') }))).toEqual(['unavailable']);
  });

  it('AC4: outside every window but fully inside a reserve slot passes', () => {
    const w = worker({
      id: 'w',
      availability: wed('10:00', '12:59'),
      reserveSlots: [range('2026-12-02T10:00:00+02:00', '2026-12-02T13:00:00+02:00')],
    });
    const result = check(request(), w);
    expect(result.violations).toEqual([]);
    expect(result.inReserve).toBe(true);
  });

  it('AC4: a reserve slot covering only part of the range does not help', () => {
    const w = worker({
      id: 'w',
      availability: [],
      reserveSlots: [range('2026-12-02T08:00:00+02:00', '2026-12-02T12:59:00+02:00')],
    });
    const result = check(request(), w);
    expect(result.violations.map((v) => v.code)).toEqual(['unavailable']);
    expect(result.inReserve).toBe(false);
  });

  it('AC4: an overlapping absence gives absent with its reason (not overridable)', () => {
    const w = worker({
      id: 'w',
      absences: [
        { range: range('2026-12-02T12:59:00+02:00', '2026-12-03T00:00:00+02:00'), reason: 'loma' },
      ],
    });
    expect(check(request(), w).violations).toEqual([
      { code: 'absent', overridable: false, text: 'Poissa: loma' },
    ]);
  });

  it("AC4: an absence with an empty reason reads 'Poissa'", () => {
    const w = worker({
      id: 'w',
      absences: [
        { range: range('2026-12-02T00:00:00+02:00', '2026-12-03T00:00:00+02:00'), reason: '' },
      ],
    });
    expect(check(request(), w).violations.map((v) => v.text)).toEqual(['Poissa']);
  });

  it('AC4: an absence that only touches the range does not count', () => {
    const w = worker({
      id: 'w',
      absences: [
        { range: range('2026-12-02T00:00:00+02:00', '2026-12-02T10:00:00+02:00'), reason: 'x' },
        { range: range('2026-12-02T13:00:00+02:00', '2026-12-02T20:00:00+02:00'), reason: 'y' },
      ],
    });
    expect(codes(request(), w)).toEqual([]);
  });
});

describe('AC5: overlapping shifts', () => {
  it('AC5: another overlapping shift gives overlap with its start and area', () => {
    const w = worker({
      id: 'w',
      shifts: [shift('other', '2026-12-02T12:00:00+02:00', '2026-12-02T14:00:00+02:00', 'Pasila')],
    });
    expect(check(request(), w).violations).toEqual([
      {
        code: 'overlap',
        overridable: false,
        text: 'Päällekkäinen vuoro klo 12.00 alkaen (Pasila)',
      },
    ]);
  });

  it('AC5: shifts that only touch the range do not overlap', () => {
    const w = worker({
      id: 'w',
      shifts: [
        shift('before', '2026-12-02T08:00:00+02:00', '2026-12-02T10:00:00+02:00'),
        shift('after', '2026-12-02T13:00:00+02:00', '2026-12-02T15:00:00+02:00'),
      ],
    });
    expect(codes(request(), w)).toEqual([]);
  });

  it("AC5: the booking's own shift is ignored", () => {
    const w = worker({
      id: 'w',
      shifts: [
        shift('booking-1', '2026-12-02T09:00:00+02:00', '2026-12-02T12:00:00+02:00', 'Pasila'),
      ],
    });
    expect(codes(request(), w)).toEqual([]);
  });
});

describe('AC6: travel buffer between areas', () => {
  const withShift = (start: string, end: string, area: string, bookingId = 'other') =>
    worker({ id: 'w', shifts: [shift(bookingId, start, end, area)] });

  it('AC6: a previous shift in another area ending 29 min before gives travel_buffer', () => {
    const w = withShift('2026-12-02T08:00:00+02:00', '2026-12-02T09:31:00+02:00', 'Pasila');
    expect(check(request(), w).violations).toEqual([
      {
        code: 'travel_buffer',
        overridable: true,
        text: 'Siirtymäaika liian lyhyt: edellinen vuoro päättyy klo 9.31 (Pasila), väliä 29 min, vaaditaan 30 min',
      },
    ]);
  });

  it('AC6: a next shift in another area starting 29 min after gives travel_buffer', () => {
    const w = withShift('2026-12-02T13:29:00+02:00', '2026-12-02T15:00:00+02:00', 'Pasila');
    expect(check(request(), w).violations).toEqual([
      {
        code: 'travel_buffer',
        overridable: true,
        text: 'Siirtymäaika liian lyhyt: seuraava vuoro alkaa klo 13.29 (Pasila), väliä 29 min, vaaditaan 30 min',
      },
    ]);
  });

  it.each([
    ['30 min before', '2026-12-02T08:00:00+02:00', '2026-12-02T09:30:00+02:00'],
    ['31 min before', '2026-12-02T08:00:00+02:00', '2026-12-02T09:29:00+02:00'],
    ['30 min after', '2026-12-02T13:30:00+02:00', '2026-12-02T15:00:00+02:00'],
    ['31 min after', '2026-12-02T13:31:00+02:00', '2026-12-02T15:00:00+02:00'],
  ])('AC6: a gap of %s in another area is fine', (_label, start, end) => {
    expect(codes(request(), withShift(start, end, 'Pasila'))).toEqual([]);
  });

  it('AC6: the same area needs no buffer', () => {
    const w = worker({
      id: 'w',
      shifts: [
        shift('a', '2026-12-02T08:00:00+02:00', '2026-12-02T10:00:00+02:00', 'Keskusta'),
        shift('b', '2026-12-02T13:00:00+02:00', '2026-12-02T14:00:00+02:00', 'Keskusta'),
      ],
    });
    expect(codes(request(), w)).toEqual([]);
  });

  it("AC6: the booking's own shift in another area is ignored", () => {
    const w = withShift(
      '2026-12-02T13:00:00+02:00',
      '2026-12-02T14:00:00+02:00',
      'Pasila',
      'booking-1',
    );
    expect(codes(request(), w)).toEqual([]);
  });
});

describe('AC7: skills and site qualifications', () => {
  it('AC7: names every missing skill (not overridable)', () => {
    const req = request({ tasks: ['perussiivous', 'lattianhoito', 'keittiosiivous'] });
    const w = worker({ id: 'w', skills: ['perus'] });
    expect(check(req, w).violations).toEqual([
      { code: 'missing_skill', overridable: false, text: 'Puuttuu taito: lattiat, keittiö' },
    ]);
  });

  it('AC7: a missing site qualification uses its label (not overridable)', () => {
    const req = request({
      site: { id: 'S1', area: 'Keskusta', requiredQualifications: ['hygieniapassi'] },
    });
    expect(check(req, worker({ id: 'w' })).violations).toEqual([
      {
        code: 'missing_qualification',
        overridable: false,
        text: 'Puuttuu pätevyys: hygieniapassi (asiakkaan vaatimus)',
      },
    ]);
  });

  it('AC7: names every missing qualification', () => {
    const req = request({
      site: {
        id: 'S1',
        area: 'Keskusta',
        requiredQualifications: ['hygieniapassi', 'rokotussuoja_48', 'turvallisuusselvitys'],
      },
    });
    const w = worker({ id: 'w', qualifications: ['turvallisuusselvitys'] });
    const violations = check(req, w).violations;
    expect(violations.map((v) => v.code)).toEqual(['missing_qualification']);
    expect(violations[0].text).toContain('hygieniapassi (asiakkaan vaatimus)');
    expect(violations[0].text).toContain('rokotussuoja (tartuntatautilaki 48 §)');
    expect(violations[0].text).not.toContain('turvallisuusselvitys');
  });

  it('AC7: no tasks and no site requirements pass even with no skills', () => {
    const w = worker({ id: 'w', skills: [], qualifications: [] });
    expect(codes(request({ tasks: [] }), w)).toEqual([]);
  });
});

describe('AC8: weekly hours', () => {
  // The default range is 180 min in the ISO week Mon 2026-11-30 to Sun 2026-12-06.
  const reserveCoveringRange = [range('2026-12-02T09:00:00+02:00', '2026-12-02T14:00:00+02:00')];

  it('AC8: counts only the ISO week of the range start, plus the new range', () => {
    const w = worker({
      id: 'w',
      shifts: [
        shift('prev-sun', '2026-11-29T08:00:00+02:00', '2026-11-29T20:00:00+02:00'),
        shift('fri', '2026-12-04T08:00:00+02:00', '2026-12-04T10:00:00+02:00'),
        shift('next-mon', '2026-12-07T08:00:00+02:00', '2026-12-07T20:00:00+02:00'),
      ],
    });
    expect(check(request(), w).weekMinutes).toBe(120 + 180);
  });

  it('AC8: a shift crossing Sunday midnight counts only its part inside the week', () => {
    const w = worker({
      id: 'w',
      shifts: [shift('night', '2026-11-29T22:00:00+02:00', '2026-11-30T02:00:00+02:00')],
    });
    expect(check(request(), w).weekMinutes).toBe(120 + 180);
  });

  it('AC8: a new range on Sunday evening is counted in its own week', () => {
    const req = request({ range: range('2026-12-06T20:00:00+02:00', '2026-12-06T23:00:00+02:00') });
    const w = worker({
      id: 'w',
      shifts: [shift('next-mon', '2026-12-07T00:00:00+02:00', '2026-12-07T05:00:00+02:00')],
    });
    expect(check(req, w).weekMinutes).toBe(180);
  });

  it("AC8: the booking's own shift is not counted", () => {
    const w = worker({
      id: 'w',
      shifts: [shift('booking-1', '2026-12-01T08:00:00+02:00', '2026-12-01T18:00:00+02:00')],
    });
    expect(check(request(), w).weekMinutes).toBe(180);
  });

  it('AC8: equal to contract passes, one minute above without reserve gives over_contract', () => {
    const at = (end: string) =>
      worker({
        id: 'w',
        contractMinutesPerWeek: 600,
        shifts: [shift('mon', '2026-11-30T08:00:00+02:00', end)],
      });
    const equal = check(request(), at('2026-11-30T15:00:00+02:00'));
    expect(equal.violations).toEqual([]);
    expect(equal.weekMinutes).toBe(600);

    const over = check(request(), at('2026-11-30T15:01:00+02:00'));
    expect(over.violations.map((v) => [v.code, v.overridable])).toEqual([['over_contract', true]]);
  });

  it('AC8: above contract inside a reserve slot is eligible', () => {
    const w = worker({
      id: 'w',
      contractMinutesPerWeek: 600,
      reserveSlots: reserveCoveringRange,
      shifts: [shift('mon', '2026-11-30T08:00:00+02:00', '2026-11-30T23:00:00+02:00')],
    });
    const result = check(request(), w);
    expect(result.eligible).toBe(true);
    expect(result.weekMinutes).toBe(900 + 180);
  });

  it('AC8: exactly 48 h inside a reserve is fine, one minute more gives over_weekly_cap', () => {
    // Mon 00:00 to Tue 21:00 is 45 h; with the 3 h range the total is 48 h.
    const at = (end: string) =>
      worker({
        id: 'w',
        contractMinutesPerWeek: 600,
        reserveSlots: reserveCoveringRange,
        shifts: [shift('long', '2026-11-30T00:00:00+02:00', end)],
      });
    const equal = check(request(), at('2026-12-01T21:00:00+02:00'));
    expect(equal.violations).toEqual([]);
    expect(equal.weekMinutes).toBe(2880);

    const over = check(request(), at('2026-12-01T21:01:00+02:00'));
    expect(over.violations.map((v) => [v.code, v.overridable])).toEqual([
      ['over_weekly_cap', true],
    ]);
  });

  it('AC8: above 48 h without reserve gives both hours violations', () => {
    const w = worker({
      id: 'w',
      contractMinutesPerWeek: 600,
      shifts: [shift('long', '2026-11-30T00:00:00+02:00', '2026-12-01T23:00:00+02:00')],
    });
    expect(codes(request(), w).sort()).toEqual(['over_contract', 'over_weekly_cap']);
  });
});
