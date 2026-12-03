// Ranking, scoring and explanations (AC9 to AC11).
import { describe, expect, it } from 'vitest';
import { formatHours, rankCandidates, type MatchRequest, type WorkerData } from './index';
import { range, request, shift, worker } from './__tests__/fixtures';

// Default request: Wed 2026-12-02 10:00 to 13:00 at site S1 (Keskusta), now 2026-11-25 08:00.
const pastVisit = (n: number) =>
  shift(
    `past-${n}`,
    `2026-11-${10 + n}T08:00:00+02:00`,
    `2026-11-${10 + n}T09:00:00+02:00`,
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

function find(req: MatchRequest, workers: WorkerData[], id: string) {
  const result = rankCandidates(req, workers);
  const hit = [...result.eligible, ...result.nearMatches].find((c) => c.workerId === id);
  if (!hit) throw new Error(`worker ${id} missing`);
  return hit;
}

describe('AC9: eligible and near-match split and order', () => {
  it('AC9: cleaners without violations are eligible, all others near-matches', () => {
    const ok = worker({ id: 'ok' });
    const noSkill = worker({ id: 'no-skill', skills: [] });
    const result = rankCandidates(request(), [noSkill, ok]);
    expect(result.eligible.map((c) => c.workerId)).toEqual(['ok']);
    expect(result.nearMatches.map((c) => c.workerId)).toEqual(['no-skill']);
  });

  it('AC9: canOverride is true only when every violation is overridable', () => {
    const overridable = worker({ id: 'a', availability: [] });
    const mixed = worker({ id: 'b', availability: [], skills: [] });
    const result = rankCandidates(request(), [overridable, mixed]);
    const byId = Object.fromEntries(result.nearMatches.map((c) => [c.workerId, c]));
    expect(byId.a.canOverride).toBe(true);
    expect(byId.b.canOverride).toBe(false);
    expect(byId.b.violations.map((v) => [v.code, v.overridable]).sort()).toEqual([
      ['missing_skill', false],
      ['unavailable', true],
    ]);
  });

  it('AC9: near-matches: overridable first, then fewer violations, then score, then name', () => {
    const travel = shift('t', '2026-12-02T13:10:00+02:00', '2026-12-02T14:00:00+02:00', 'Pasila');
    const workers = [
      worker({ id: 'skill', name: 'A', skills: [] }),
      // The two-violation workers know the site, so they score higher than their one-violation
      // peers: only the violation count can put them after.
      worker({
        id: 'skill+unavail',
        name: 'A',
        skills: [],
        availability: [],
        shifts: [pastVisit(2)],
      }),
      worker({
        id: 'unavail+travel',
        name: 'A',
        availability: [],
        shifts: [travel, pastVisit(2)],
      }),
      worker({ id: 'unavail-b', name: 'B', availability: [] }),
      worker({ id: 'unavail-a', name: 'A', availability: [] }),
      worker({ id: 'unavail-familiar', name: 'Z', availability: [], shifts: [pastVisit(1)] }),
    ];
    const result = rankCandidates(request(), workers);
    expect(result.eligible).toEqual([]);
    expect(result.nearMatches.map((c) => c.workerId)).toEqual([
      'unavail-familiar',
      'unavail-a',
      'unavail-b',
      'unavail+travel',
      'skill',
      'skill+unavail',
    ]);
  });
});

describe('AC10: scores', () => {
  // One worker that gets familiarity, continuity and reserve, and one that gets only half fairness.
  const allButFairness = worker({
    id: 'cur',
    reserveSlots: reserve,
    shifts: [pastVisit(1), mondayShift(600)],
  });
  const halfFairness = worker({
    id: 'half',
    contractMinutesPerWeek: 1200,
    shifts: [mondayShift(600)],
  });

  // Plan 012: familiarity scales with visits; one earlier visit gives a quarter of its weight.
  it.each([
    ['advance', 8 + 20 + 10, 20],
    ['short_notice', 5 + 40 + 30, 5],
    ['in_progress', 5 + 40 + 30, 5],
  ] as const)('AC10: %s weights', (urgency, curScore, halfScore) => {
    const req = request({ urgency, currentWorkerId: 'cur' });
    expect(find(req, [allButFairness, halfFairness], 'cur').score).toBe(curScore);
    expect(find(req, [allButFairness, halfFairness], 'half').score).toBe(halfScore);
  });

  it('AC10: full fairness with no hours this week, no other factor', () => {
    expect(find(request(), [worker({ id: 'w' })], 'w').score).toBe(40);
  });

  it('AC10: familiarity needs a shift at this site that ended before now', () => {
    const future = shift(
      'future',
      '2026-12-09T08:00:00+02:00',
      '2026-12-09T09:00:00+02:00',
      'Keskusta',
      'S1',
    );
    const otherSite = shift(
      'o',
      '2026-11-11T08:00:00+02:00',
      '2026-11-11T09:00:00+02:00',
      'Keskusta',
      'S2',
    );
    expect(find(request(), [worker({ id: 'w', shifts: [future, otherSite] })], 'w').score).toBe(40);
    // 40 fairness + a quarter of 30 familiarity for one visit (plan 012).
    expect(find(request(), [worker({ id: 'w', shifts: [pastVisit(1)] })], 'w').score).toBe(48);
  });

  it('AC10: a reserve volunteer gets no fairness and a high week total does not lower them', () => {
    const low = worker({ id: 'low', name: 'A', reserveSlots: reserve });
    const high = worker({
      id: 'high',
      name: 'B',
      reserveSlots: reserve,
      shifts: [mondayShift(1500)],
    });
    const result = rankCandidates(request(), [high, low]);
    expect(result.eligible.map((c) => [c.workerId, c.score])).toEqual([
      ['low', 10],
      ['high', 10],
    ]);
  });

  it('AC10: contract 0 gives no fairness and does not crash', () => {
    const w = worker({ id: 'w', contractMinutesPerWeek: 0, reserveSlots: reserve });
    const result = find(request(), [w], 'w');
    expect(result.score).toBe(10);
    expect(Number.isInteger(result.score)).toBe(true);
  });

  it('AC10: scores are integers from 0 to 100', () => {
    // 40 * (1 - 100/2250) = 38.2..., so the score must be rounded.
    const w = worker({ id: 'w', shifts: [mondayShift(100)] });
    const score = find(request(), [w], 'w').score;
    expect(Number.isInteger(score)).toBe(true);
    expect(score).toBeGreaterThanOrEqual(38);
    expect(score).toBeLessThanOrEqual(39);
  });

  it('AC10: equal scores are ordered by Finnish name order, then id', () => {
    const workers = [
      worker({ id: 'x', name: 'Ärje' }),
      worker({ id: 'b', name: 'Aalto' }),
      worker({ id: 'y', name: 'Zetterberg' }),
      worker({ id: 'a', name: 'Aalto' }),
    ];
    const result = rankCandidates(request(), workers);
    expect(result.eligible.map((c) => c.workerId)).toEqual(['a', 'b', 'y', 'x']);
  });

  it('AC10: the same input gives the same output, whatever the input order', () => {
    const workers = [
      worker({ id: 'w1', shifts: [pastVisit(1)] }),
      worker({ id: 'w2', reserveSlots: reserve }),
      worker({ id: 'w3', skills: [] }),
      worker({ id: 'w4', availability: [] }),
      worker({ id: 'w5' }),
    ];
    const first = rankCandidates(request(), workers);
    expect(rankCandidates(request(), workers)).toEqual(first);
    expect(rankCandidates(request(), [...workers].reverse())).toEqual(first);
  });
});

describe('AC11: Finnish explanations', () => {
  it('AC11: current cleaner, one past visit, hours this week', () => {
    const w = worker({
      id: 'w',
      contractMinutesPerWeek: 1800,
      shifts: [pastVisit(1), mondayShift(180)],
    });
    expect(find(request({ currentWorkerId: 'w' }), [w], 'w').explanation).toEqual([
      'Nykyinen siivooja',
      'Kohde tuttu (1 aiempi käynti)',
      'Tunteja tällä viikolla 6/30 h',
    ]);
  });

  it('AC11: several past visits use the plural form', () => {
    const w = worker({ id: 'w', shifts: [pastVisit(1), pastVisit(2), pastVisit(3)] });
    expect(find(request(), [w], 'w').explanation).toContain('Kohde tuttu (3 aiempaa käyntiä)');
  });

  it('AC11: a reserve volunteer within contract hours', () => {
    const w = worker({ id: 'w', reserveSlots: reserve });
    expect(find(request(), [w], 'w').explanation).toEqual(['Ilmoittautunut varalle']);
  });

  it('AC11: a reserve volunteer above contract hours does extra work', () => {
    const w = worker({
      id: 'w',
      contractMinutesPerWeek: 1200,
      reserveSlots: reserve,
      shifts: [mondayShift(1140)],
    });
    expect(find(request(), [w], 'w').explanation).toEqual([
      'Lisätyö, ilmoittautunut varalle, 22/20 h',
    ]);
  });

  it('AC11: a near-match lists violation texts first, then the eligible-style lines', () => {
    const w = worker({ id: 'w', contractMinutesPerWeek: 1200, shifts: [mondayShift(1140)] });
    expect(find(request(), [w], 'w').explanation).toEqual([
      'Ylittää sopimustunnit 2 h:lla, ei suostumusta (22/20 h)',
      'Tunteja tällä viikolla 22/20 h',
    ]);
  });

  it('AC11: half hours use a decimal comma', () => {
    const w = worker({ id: 'w', contractMinutesPerWeek: 1200, shifts: [mondayShift(1110)] });
    expect(find(request(), [w], 'w').explanation[0]).toBe(
      'Ylittää sopimustunnit 1,5 h:lla, ei suostumusta (21,5/20 h)',
    );
    expect(formatHours(90)).toBe('1,5');
    expect(formatHours(1320)).toBe('22');
  });

  it('AC11: above the 48 h cap', () => {
    const w = worker({
      id: 'w',
      contractMinutesPerWeek: 600,
      reserveSlots: reserve,
      shifts: [mondayShift(2820)],
    });
    expect(find(request(), [w], 'w').explanation[0]).toBe('Ylittää 48 h viikkorajan (50/48 h)');
  });

  it('AC11: every explanation is non-empty and has no em or en dash', () => {
    const workers = [
      worker({ id: 'cur', shifts: [pastVisit(1), pastVisit(2)] }),
      worker({ id: 'res', reserveSlots: reserve, contractMinutesPerWeek: 0 }),
      worker({
        id: 'abs',
        absences: [
          {
            range: range('2026-12-02T00:00:00+02:00', '2026-12-03T00:00:00+02:00'),
            reason: 'sairas',
          },
        ],
      }),
      worker({
        id: 'ovl',
        shifts: [shift('o', '2026-12-02T11:00:00+02:00', '2026-12-02T12:00:00+02:00', 'Pasila')],
      }),
      worker({
        id: 'trv',
        shifts: [shift('t', '2026-12-02T08:00:00+02:00', '2026-12-02T09:45:00+02:00', 'Pasila')],
      }),
      worker({ id: 'skl', skills: [] }),
      worker({ id: 'unv', availability: [] }),
      worker({ id: 'cap', shifts: [mondayShift(2820)] }),
    ];
    const req = request({
      currentWorkerId: 'cur',
      tasks: ['perussiivous', 'ikkunanpesu'],
      site: { id: 'S1', area: 'Keskusta', requiredQualifications: ['hygieniapassi'] },
    });
    const result = rankCandidates(req, workers);
    const all = [...result.eligible, ...result.nearMatches];
    expect(all).toHaveLength(workers.length);
    for (const candidate of all) {
      expect(candidate.explanation.length).toBeGreaterThan(0);
      for (const line of candidate.explanation) {
        expect(line.trim()).not.toBe('');
        expect(line).not.toMatch(/[–—]/);
      }
    }
  });
});

describe('010 AC16: metQualifications', () => {
  const site = (requiredQualifications: MatchRequest['site']['requiredQualifications']) =>
    request({ site: { id: 'S1', area: 'Keskusta', requiredQualifications } });

  it('010 AC16: empty for everyone when the site requires none', () => {
    const result = rankCandidates(site([]), [
      worker({ id: 'ok', qualifications: ['hygieniapassi'] }),
      worker({ id: 'near', availability: [], qualifications: ['turvallisuusselvitys'] }),
    ]);
    expect(result.eligible.map((c) => c.metQualifications)).toEqual([[]]);
    expect(result.nearMatches.map((c) => c.metQualifications)).toEqual([[]]);
  });

  it('010 AC16: a near-match holding one of two required lists only that one', () => {
    const req = site(['hygieniapassi', 'turvallisuusselvitys']);
    expect(
      find(req, [worker({ id: 'half', qualifications: ['turvallisuusselvitys'] })], 'half')
        .metQualifications,
    ).toEqual(['turvallisuusselvitys']);
  });

  it("010 AC16: only the required ones, in the site's order, extras left out", () => {
    const req = site(['turvallisuusselvitys', 'hygieniapassi']);
    const all = worker({
      id: 'all',
      qualifications: ['hygieniapassi', 'tyoturvallisuuskortti', 'turvallisuusselvitys'],
    });
    const result = rankCandidates(req, [all]);
    expect(result.eligible.map((c) => c.metQualifications)).toEqual([
      ['turvallisuusselvitys', 'hygieniapassi'],
    ]);
  });
});
