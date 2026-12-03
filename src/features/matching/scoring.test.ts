// Score breakdown (plan 006, AC1 and AC3), tested through rankCandidates.
import { describe, expect, it } from 'vitest';
import {
  SCORE_WEIGHTS,
  rankCandidates,
  type MatchRequest,
  type RankedCandidate,
  type UrgencyTier,
  type WorkerData,
} from './index';
import { range, request, shift, worker } from './__tests__/fixtures';

// Default request: Wed 2026-12-02 10:00 to 13:00 at site S1, now 2026-11-25 08:00.
const pastVisit = shift(
  'past',
  '2026-11-11T08:00:00+02:00',
  '2026-11-11T09:00:00+02:00',
  'Keskusta',
  'S1',
);
const reserve = [range('2026-12-02T09:00:00+02:00', '2026-12-02T14:00:00+02:00')];
/** A Monday shift in the request's ISO week, of the given length in minutes. */
const mondayShift = (minutes: number) => {
  const start = new Date('2026-11-30T00:00:00+02:00');
  return {
    bookingId: `mon-${minutes}`,
    siteId: 'other-site',
    area: 'Keskusta',
    range: { start, end: new Date(start.getTime() + minutes * 60_000) },
  };
};

function all(req: MatchRequest, workers: WorkerData[]): RankedCandidate[] {
  const result = rankCandidates(req, workers);
  return [...result.eligible, ...result.nearMatches];
}

function find(req: MatchRequest, workers: WorkerData[], id: string): RankedCandidate {
  const hit = all(req, workers).find((c) => c.workerId === id);
  if (!hit) throw new Error(`worker ${id} missing`);
  return hit;
}

const sum = (c: RankedCandidate) => c.scoreParts.reduce((total, part) => total + part.points, 0);

// A mix of cleaners that exercises every part and a range of fairness shares.
const mixedWorkers = (): WorkerData[] => [
  worker({ id: 'plain' }),
  worker({ id: 'familiar', shifts: [pastVisit] }),
  worker({ id: 'current' }),
  worker({ id: 'reserve', reserveSlots: reserve }),
  worker({ id: 'busy', shifts: [mondayShift(1000)] }),
  worker({ id: 'odd', contractMinutesPerWeek: 1337, shifts: [mondayShift(333)] }),
  worker({ id: 'zero-contract', contractMinutesPerWeek: 0, reserveSlots: reserve }),
  worker({ id: 'near', skills: [], shifts: [pastVisit, mondayShift(700)] }),
];

describe('AC1: scoreParts on ranked candidates', () => {
  it.each<UrgencyTier>(['advance', 'short_notice', 'in_progress'])(
    'AC1: %s: four parts in order, max equals the tier weight, integer points within max, sum equals score',
    (urgency) => {
      const weights = SCORE_WEIGHTS[urgency];
      const candidates = all(request({ urgency, currentWorkerId: 'current' }), mixedWorkers());
      expect(candidates).toHaveLength(8);
      for (const c of candidates) {
        expect(c.scoreParts.map((p) => [p.key, p.max])).toEqual([
          ['fairness', weights.fairness],
          ['familiarity', weights.familiarity],
          ['continuity', weights.continuity],
          ['reserve', weights.reserve],
        ]);
        for (const part of c.scoreParts) {
          expect(Number.isInteger(part.points)).toBe(true);
          expect(part.points).toBeGreaterThanOrEqual(0);
          expect(part.points).toBeLessThanOrEqual(part.max);
        }
        expect(sum(c)).toBe(c.score);
      }
    },
  );

  it('AC1: a near-match carries its parts too, and they add up to its score', () => {
    const result = rankCandidates(request(), mixedWorkers());
    const near = result.nearMatches.find((c) => c.workerId === 'near');
    expect(near).toBeDefined();
    expect(near!.scoreParts).toHaveLength(4);
    // One earlier visit: a quarter of the 30 familiarity points (plan 012).
    expect(near!.scoreParts[1]).toMatchObject({ key: 'familiarity', points: 8 });
    expect(sum(near!)).toBe(near!.score);
  });

  it('AC1: continuity and reserve are all or nothing, familiarity scales with visits (plan 012), Finnish texts', () => {
    const req = request({ urgency: 'advance', currentWorkerId: 'current' });
    const workers = mixedWorkers();
    const familiar = find(req, workers, 'familiar').scoreParts;
    expect(familiar[1]).toMatchObject({ points: 8 });
    expect(familiar[1].text).toMatch(/^Kohde tuttu/);
    expect(
      find(req, workers, 'plain')
        .scoreParts.slice(1)
        .map((p) => [p.points, p.text]),
    ).toEqual([
      [0, 'Kohde ei tuttu'],
      [0, 'Ei nykyinen siivooja'],
      [0, 'Ei varalla'],
    ]);
    expect(find(req, workers, 'current').scoreParts[2]).toMatchObject({
      points: 20,
      text: 'Nykyinen siivooja',
    });
    expect(find(req, workers, 'reserve').scoreParts[3]).toMatchObject({
      points: 10,
      text: 'Varalla tähän aikaan',
    });
  });

  it('AC1: a reserve volunteer gets 0 fairness points with "ei lasketa varalla oleville"', () => {
    const part = find(request(), [worker({ id: 'r', reserveSlots: reserve })], 'r').scoreParts[0];
    expect(part.key).toBe('fairness');
    expect(part.points).toBe(0);
    expect(part.text).toContain('ei lasketa varalla oleville');
  });

  it('AC1: a cleaner with free contract hours gets fairness points with the free share in the text', () => {
    const part = find(request(), [worker({ id: 'p' })], 'p').scoreParts[0];
    expect(part.points).toBeGreaterThan(0);
    // Plan 012 renamed fairness to "Vapaata työaikaa" and added the hours to its text.
    expect(part.text).toMatch(
      /^Tällä viikolla \d+(,\d)?\/\d+(,\d)? h käytetty ennen tätä vuoroa, \d+ % vapaana$/,
    );
  });
});

describe('AC3: seed scenario 3 shape (short notice, familiar reserve volunteer, not current)', () => {
  // Plan 012: one earlier visit gives a quarter of the 20 familiarity points.
  it('AC3: reserve 30/30, familiarity 5/20, continuity 0/40, fairness 0/10, total 35', () => {
    const laura = worker({ id: 'laura', reserveSlots: reserve, shifts: [pastVisit] });
    const c = find(
      request({ urgency: 'short_notice', currentWorkerId: 'other' }),
      [laura],
      'laura',
    );
    expect(c.scoreParts.map((p) => [p.key, p.points, p.max])).toEqual([
      ['fairness', 0, 10],
      ['familiarity', 5, 20],
      ['continuity', 0, 40],
      ['reserve', 30, 30],
    ]);
    expect(c.scoreParts[0].text).toContain('ei lasketa varalla oleville');
    expect(c.score).toBe(35);
  });
});
