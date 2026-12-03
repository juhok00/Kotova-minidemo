// Zero-hour contract texts (plan 008, AC9). Rules are unchanged; only the wording is new.
import { describe, expect, it } from 'vitest';
import { rankCandidates, type WorkerData } from './index';
import { range, request, worker } from './__tests__/fixtures';

// Default request: Wed 2026-12-02 10:00 to 13:00 (3 h), now 2026-11-25.
const ZERO_HOUR_VIOLATION =
  'Nollatuntisopimus: vaatii suostumuksen (varalla tai poikkeus perusteluineen)';
const RESERVE = [range('2026-12-02T09:00:00+02:00', '2026-12-02T14:00:00+02:00')];

function rank(w: WorkerData) {
  return rankCandidates(request(), [w]);
}

describe('AC9: zero-hour contract texts', () => {
  it('AC9: outside a reserve slot a zero-hour cleaner is an overridable near-match with the new texts', () => {
    const { eligible, nearMatches } = rank(worker({ id: 'oona', contractMinutesPerWeek: 0 }));

    expect(eligible).toEqual([]);
    const [near] = nearMatches;
    expect(near.violations).toEqual([
      { code: 'over_contract', overridable: true, text: ZERO_HOUR_VIOLATION },
    ]);
    expect(near.canOverride).toBe(true);
    expect(near.explanation).toContain('Nollatuntisopimus, tällä viikolla 3 h');
  });

  it('AC9: inside a reserve slot the zero-hour cleaner is eligible as before', () => {
    const { eligible, nearMatches } = rank(
      worker({ id: 'oona', contractMinutesPerWeek: 0, reserveSlots: RESERVE }),
    );

    expect(nearMatches).toEqual([]);
    expect(eligible.map((c) => c.workerId)).toEqual(['oona']);
    expect(eligible[0].explanation.join(' ')).not.toContain('Nollatuntisopimus');
  });

  it('AC9: a non-zero contract keeps the old over-contract texts', () => {
    const [near] = rank(worker({ id: 'w', contractMinutesPerWeek: 60 })).nearMatches;

    expect(near.violations.map((v) => v.text)).toEqual([
      'Ylittää sopimustunnit 2 h:lla, ei suostumusta (3/1 h)',
    ]);
    expect(near.explanation).toContain('Tunteja tällä viikolla 3/1 h');
    expect(near.explanation.join(' ')).not.toContain('Nollatuntisopimus');
  });
});
