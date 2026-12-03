// Plan 012: who the regular cleaner (vakiosiivooja) is, and the texts shown for them (AC1, AC7).
import { describe, expect, it } from 'vitest';
import {
  pickRegularCleaner,
  regularCleanerFromRows,
  regularCleanerLine,
  regularCleanerText,
  type RegularVisitRef,
} from './index';

const visit = (overrides: Partial<RegularVisitRef> & { id: string }): RegularVisitRef => ({
  workerId: `w-${overrides.id}`,
  workerName: `Name ${overrides.id}`,
  recurrence: 'weekly',
  startsOn: '2026-01-05',
  ...overrides,
});

describe('AC1: pickRegularCleaner', () => {
  it("AC1: the booking's own visit wins over site visits that start earlier", () => {
    const own = visit({
      id: 'v2',
      workerId: 'maija',
      workerName: 'Maija',
      recurrence: 'biweekly',
      startsOn: '2026-06-01',
    });
    const earlier = visit({ id: 'v1', workerId: 'ville', startsOn: '2025-01-01' });

    expect(pickRegularCleaner(own, [earlier, own])).toEqual({
      workerId: 'maija',
      name: 'Maija',
      recurrence: 'biweekly',
    });
  });

  it('AC1: without an own visit, the site visit with the earliest starts_on wins in any input order', () => {
    const late = visit({ id: 'a', workerId: 'late', startsOn: '2026-03-02' });
    const early = visit({
      id: 'z',
      workerId: 'early',
      startsOn: '2026-01-05',
      recurrence: 'every_4_weeks',
    });
    const middle = visit({ id: 'm', workerId: 'middle', startsOn: '2026-02-02' });

    expect(pickRegularCleaner(null, [late, early, middle])?.workerId).toBe('early');
    expect(pickRegularCleaner(null, [middle, late, early])?.workerId).toBe('early');
    expect(pickRegularCleaner(null, [early, middle, late])?.recurrence).toBe('every_4_weeks');
  });

  it('AC1: equal starts_on: the visit with the lowest id wins', () => {
    const b = visit({ id: 'b', workerId: 'second' });
    const a = visit({ id: 'a', workerId: 'first' });

    expect(pickRegularCleaner(null, [b, a])?.workerId).toBe('first');
    expect(pickRegularCleaner(null, [a, b])?.workerId).toBe('first');
  });

  it('AC1: no own visit and no site visits gives null', () => {
    expect(pickRegularCleaner(null, [])).toBeNull();
  });

  it('AC1: regularCleanerFromRows applies the same rule to database rows', () => {
    const row = (id: string, workerId: string, startsOn: string, name: string) => ({
      id,
      worker_id: workerId,
      recurrence: 'biweekly',
      starts_on: startsOn,
      worker: { name },
    });

    expect(
      regularCleanerFromRows(null, [
        row('2', 'late', '2026-04-01', 'Late'),
        row('1', 'early', '2026-01-01', 'Early'),
      ]),
    ).toEqual({ workerId: 'early', name: 'Early', recurrence: 'biweekly' });
    expect(
      regularCleanerFromRows(row('9', 'own', '2026-09-01', 'Own'), [
        row('1', 'early', '2026-01-01', 'Early'),
      ]),
    ).toEqual({ workerId: 'own', name: 'Own', recurrence: 'biweekly' });
    expect(regularCleanerFromRows(null, [])).toBeNull();
    expect(regularCleanerFromRows(undefined, null)).toBeNull();
  });
});

describe('AC2, AC3, AC7: regular cleaner texts', () => {
  it('AC7: the page text is "<name>, <recurrence label>"', () => {
    expect(
      regularCleanerText({ workerId: 'm', name: 'Maija Korhonen', recurrence: 'every_4_weeks' }),
    ).toBe('Maija Korhonen, kuukausittain (4 viikon välein)');
    expect(
      regularCleanerText({ workerId: 'm', name: 'Maija Korhonen', recurrence: 'weekly' }),
    ).toBe('Maija Korhonen, viikoittain');
  });

  it('AC2, AC3: the explanation line says "aina ensimmäisenä" only for an eligible cleaner', () => {
    expect(regularCleanerLine('biweekly', true)).toBe(
      'Vakiosiivooja: joka toinen viikko, aina ensimmäisenä',
    );
    expect(regularCleanerLine('biweekly', false)).toBe('Vakiosiivooja: joka toinen viikko');
  });
});
