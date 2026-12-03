// Plan 012: familiarity scales with earlier visits (AC15) and the fairness part reads as free
// working time with the hours (AC14).
import { describe, expect, it } from 'vitest';
import {
  SCORE_PART_LABELS,
  SCORE_WEIGHTS,
  rankCandidates,
  type MatchRequest,
  type ScorePartKey,
  type UrgencyTier,
  type WorkerData,
} from './index';
import { range, request, shift, worker } from './__tests__/fixtures';

// Default request: Wed 2026-12-02 10:00 to 13:00 at site S1 (Keskusta), now 2026-11-25 08:00.
const pastVisits = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    shift(
      `past-${i}`,
      `2026-11-${10 + i}T08:00:00+02:00`,
      `2026-11-${10 + i}T09:00:00+02:00`,
      'Keskusta',
      'S1',
    ),
  );
const mondayShift = (minutes: number) => {
  const start = new Date('2026-11-30T00:00:00+02:00');
  return {
    bookingId: `mon-${minutes}`,
    siteId: 'other-site',
    area: 'Keskusta',
    range: { start, end: new Date(start.getTime() + minutes * 60_000) },
  };
};

function part(req: MatchRequest, w: WorkerData, key: ScorePartKey) {
  const result = rankCandidates(req, [w]);
  const candidate = [...result.eligible, ...result.nearMatches][0];
  const hit = candidate.scoreParts.find((p) => p.key === key);
  if (!hit) throw new Error(`part ${key} missing`);
  return hit;
}

const TIERS: UrgencyTier[] = ['advance', 'short_notice', 'in_progress'];
const VISIT_COUNTS = [0, 1, 2, 3, 4, 6];

describe('AC15: familiarity scales with earlier visits, full at 4', () => {
  for (const urgency of TIERS) {
    it.each(VISIT_COUNTS)(`AC15: ${urgency}: %i visits`, (visits) => {
      const weight = SCORE_WEIGHTS[urgency].familiarity;
      const familiarity = part(
        request({ urgency }),
        worker({ id: 'w', shifts: pastVisits(visits) }),
        'familiarity',
      );

      expect(familiarity.points).toBe(Math.round((weight * Math.min(visits, 4)) / 4));
      expect(familiarity.max).toBe(weight);
      // With no visits the text is "Kohde ei tuttu"; with visits it starts "Kohde tuttu".
      if (visits === 0) expect(familiarity.text).toMatch(/^Kohde ei tuttu/);
      else {
        expect(familiarity.text).toMatch(/^Kohde tuttu/);
        expect(familiarity.text).toContain(String(visits));
      }
    });
  }

  it('AC15: advance weight 30: 1, 2, 3 visits give 8, 15, 23 points (rounded quarters)', () => {
    const points = [1, 2, 3].map(
      (visits) =>
        part(request(), worker({ id: 'w', shifts: pastVisits(visits) }), 'familiarity').points,
    );
    expect(points).toEqual([8, 15, 23]);
  });
});

describe('AC14: the fairness part is "Vapaata työaikaa" with the hours', () => {
  it('AC14: the label is "vapaata työaikaa"', () => {
    expect(SCORE_PART_LABELS.fairness).toBe('vapaata työaikaa');
  });

  it('AC14: 6 h used of 30 h before this shift: 80 % free, in the text and the points', () => {
    const fairness = part(
      request(),
      worker({ id: 'w', contractMinutesPerWeek: 1800, shifts: [mondayShift(360)] }),
      'fairness',
    );

    expect(fairness.text).toContain(
      'Tällä viikolla 6/30 h käytetty ennen tätä vuoroa, 80 % vapaana',
    );
    expect(fairness.points).toBe(Math.round(SCORE_WEIGHTS.advance.fairness * 0.8));
    expect(fairness.text).not.toMatch(/tasapuolisuus/i);
  });

  it('AC14: a reserve volunteer gets no points and a text saying why', () => {
    const fairness = part(
      request(),
      worker({
        id: 'w',
        reserveSlots: [range('2026-12-02T09:00:00+02:00', '2026-12-02T14:00:00+02:00')],
      }),
      'fairness',
    );
    expect(fairness.points).toBe(0);
    expect(fairness.text).toMatch(/varalla/);
    expect(fairness.text).not.toMatch(/tasapuolisuus/i);
  });

  it('AC14: a zero-hour cleaner gets no points and a text that does not claim free hours', () => {
    const fairness = part(request(), worker({ id: 'w', contractMinutesPerWeek: 0 }), 'fairness');
    expect(fairness.points).toBe(0);
    expect(fairness.text.length).toBeGreaterThan(0);
    expect(fairness.text).not.toMatch(/% vapaana/);
    expect(fairness.text).not.toMatch(/tasapuolisuus/i);
  });
});
