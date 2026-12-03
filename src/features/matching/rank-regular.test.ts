// Plan 012: the regular cleaner first in rankCandidates (AC2, AC3, AC4).
import { describe, expect, it } from 'vitest';
import { rankCandidates, type MatchRequest, type Recurrence, type WorkerData } from './index';
import { request, shift, worker } from './__tests__/fixtures';

// Default request: Wed 2026-12-02 10:00 to 13:00 at site S1 (Keskusta), now 2026-11-25 08:00.
const pastVisit = (n: number) =>
  shift(
    `past-${n}`,
    `2026-11-${10 + n}T08:00:00+02:00`,
    `2026-11-${10 + n}T09:00:00+02:00`,
    'Keskusta',
    'S1',
  );
/** A Monday shift in the request's ISO week, so the cleaner has fewer free hours. */
const mondayShift = (minutes: number) => {
  const start = new Date('2026-11-30T00:00:00+02:00');
  return {
    bookingId: `mon-${minutes}`,
    siteId: 'other-site',
    area: 'Keskusta',
    range: { start, end: new Date(start.getTime() + minutes * 60_000) },
  };
};
const travel = shift('t', '2026-12-02T13:10:00+02:00', '2026-12-02T14:00:00+02:00', 'Pasila');

const withRegular = (workerId: string, recurrence: Recurrence = 'weekly'): MatchRequest =>
  request({ regularCleaner: { workerId, recurrence } });
const ids = (list: { workerId: string }[]) => list.map((c) => c.workerId);
const byId = <T extends { workerId: string }>(list: T[]) =>
  Object.fromEntries(list.map((c) => [c.workerId, c]));

// Eligible cleaners with clearly different scores; "regular" has the lowest.
const ELIGIBLE: WorkerData[] = [
  worker({ id: 'regular', name: 'A', shifts: [mondayShift(1800)] }),
  worker({
    id: 'familiar',
    name: 'B',
    shifts: [pastVisit(1), pastVisit(2), pastVisit(3), pastVisit(4)],
  }),
  worker({ id: 'fresh', name: 'C' }),
  worker({ id: 'busy', name: 'D', shifts: [mondayShift(900)] }),
];

describe('AC2: an eligible regular cleaner is first', () => {
  it.each<[Recurrence, string]>([
    ['weekly', 'viikoittain'],
    ['biweekly', 'joka toinen viikko'],
    ['every_4_weeks', 'kuukausittain (4 viikon välein)'],
  ])(
    'AC2: %s: first whatever the score, with the "aina ensimmäisenä" line first',
    (recurrence, label) => {
      const baseline = rankCandidates(request(), ELIGIBLE);
      const result = rankCandidates(withRegular('regular', recurrence), ELIGIBLE);

      // The fixture only proves something if the regular cleaner is not already first.
      expect(ids(baseline.eligible)[0]).not.toBe('regular');
      expect(Math.min(...baseline.eligible.map((c) => c.score))).toBe(
        byId(baseline.eligible).regular.score,
      );

      expect(result.eligible[0].workerId).toBe('regular');
      expect(result.eligible[0].explanation[0]).toBe(`Vakiosiivooja: ${label}, aina ensimmäisenä`);
      expect(result.eligible[0].explanation.slice(1)).toEqual(
        byId(baseline.eligible).regular.explanation,
      );
    },
  );

  it('AC2: the others keep their order, and no score or score part changes', () => {
    const baseline = rankCandidates(request(), ELIGIBLE);
    const result = rankCandidates(withRegular('regular'), ELIGIBLE);

    expect(ids(result.eligible).slice(1)).toEqual(
      ids(baseline.eligible).filter((id) => id !== 'regular'),
    );
    const before = byId(baseline.eligible);
    for (const candidate of result.eligible) {
      expect(candidate.score).toBe(before[candidate.workerId].score);
      expect(candidate.scoreParts).toEqual(before[candidate.workerId].scoreParts);
    }
    for (const candidate of result.eligible.slice(1)) {
      expect(candidate.explanation).toEqual(before[candidate.workerId].explanation);
    }
  });
});

describe('AC3: a near-match regular cleaner is first within its own group', () => {
  it('AC3: overridable with more violations, still first among the overridable ones', () => {
    const workers = [
      worker({ id: 'one-violation', name: 'A', availability: [] }),
      worker({ id: 'regular', name: 'B', availability: [], shifts: [travel] }),
      worker({ id: 'blocked', name: 'C', skills: [] }),
      worker({ id: 'ok', name: 'D' }),
    ];
    const baseline = rankCandidates(request(), workers);
    const result = rankCandidates(withRegular('regular', 'biweekly'), workers);

    const base = byId(baseline.nearMatches);
    expect(base.regular.canOverride).toBe(true);
    expect(base.regular.violations.length).toBeGreaterThan(base['one-violation'].violations.length);
    expect(ids(baseline.nearMatches)).toEqual(['one-violation', 'regular', 'blocked']);

    expect(ids(result.eligible)).toEqual(['ok']);
    expect(ids(result.nearMatches)).toEqual(['regular', 'one-violation', 'blocked']);

    // The line comes right after the violation lines; the rest of the explanation is unchanged.
    const regular = byId(result.nearMatches).regular;
    const n = regular.violations.length;
    expect(regular.explanation.slice(0, n)).toEqual(regular.violations.map((v) => v.text));
    expect(regular.explanation[n]).toBe('Vakiosiivooja: joka toinen viikko');
    expect([...regular.explanation.slice(0, n), ...regular.explanation.slice(n + 1)]).toEqual(
      base.regular.explanation,
    );
    expect(regular.score).toBe(base.regular.score);
  });

  it('AC3: a blocked regular cleaner stays after the overridable group, first among the blocked', () => {
    const workers = [
      worker({ id: 'overridable', name: 'A', availability: [] }),
      worker({ id: 'blocked-one', name: 'B', skills: [] }),
      worker({ id: 'regular', name: 'C', skills: [], availability: [] }),
    ];
    const baseline = rankCandidates(request(), workers);
    const result = rankCandidates(withRegular('regular', 'every_4_weeks'), workers);

    expect(ids(baseline.nearMatches)).toEqual(['overridable', 'blocked-one', 'regular']);
    expect(ids(result.nearMatches)).toEqual(['overridable', 'regular', 'blocked-one']);
    expect(byId(result.nearMatches).regular.canOverride).toBe(false);
    expect(byId(result.nearMatches).regular.explanation).toContain(
      'Vakiosiivooja: kuukausittain (4 viikon välein)',
    );
  });
});

describe('AC4: no regular cleaner changes nothing', () => {
  const workers = [
    ...ELIGIBLE,
    worker({ id: 'near', name: 'E', availability: [] }),
    worker({ id: 'blocked', name: 'F', skills: [] }),
  ];

  // The fixture request has no regularCleaner field at all (the "absent" case), as before 012.
  it.each<[string, MatchRequest]>([
    ['null', request({ regularCleaner: null })],
    ['an unknown worker id', withRegular('nobody')],
  ])('AC4: %s gives the same ranking as an absent regular cleaner', (_label, req) => {
    expect('regularCleaner' in request()).toBe(false);
    expect(rankCandidates(req, workers)).toEqual(rankCandidates(request(), workers));
  });
});
