import { describe, expect, it } from 'vitest';
import {
  RECURRENCES,
  SERVICES,
  SKILLS,
  TASKS,
  TASKS_BY_SITE_KIND,
  TASK_SKILLS,
  serviceLabel,
  tasksForSiteKind,
  type RegularSchedule,
} from './index';

// The same literal lists are asserted against the SQL functions in
// supabase/tests/09_home_cleaning.test.sql, so TypeScript and the database cannot drift apart.
// Plan 012 removed 'ikkunat' and 'kosteat_tilat': home tasks and window washing are basic.
const EXPECTED_SKILLS = ['perus', 'lattiat', 'keittio', 'desinfiointi'];
const EXPECTED_TASKS = [
  'perussiivous',
  'ikkunanpesu',
  'lattianhoito',
  'keittiosiivous',
  'tehodesinfiointi',
  'kylpyhuone_sauna',
  'uuni_jaakaappi',
  'kaappien_sisapinnat',
];
const EXPECTED_SERVICES = [
  'kotisiivous',
  'kertasiivous',
  'muuttosiivous',
  'ikkunanpesu',
  'toimitilasiivous',
];
const EXPECTED_RECURRENCES = ['weekly', 'biweekly', 'every_4_weeks'];
const HOME_TASKS = [
  'perussiivous',
  'kylpyhuone_sauna',
  'uuni_jaakaappi',
  'ikkunanpesu',
  'kaappien_sisapinnat',
];
const BUSINESS_TASKS = [
  'perussiivous',
  'ikkunanpesu',
  'lattianhoito',
  'keittiosiivous',
  'tehodesinfiointi',
];

describe('vocabularies shared with the database', () => {
  it('AC1: skills, tasks, services and recurrences are the SQL lists in the same order', () => {
    expect([...SKILLS]).toEqual(EXPECTED_SKILLS);
    expect([...TASKS]).toEqual(EXPECTED_TASKS);
    expect([...SERVICES]).toEqual(EXPECTED_SERVICES);
    expect([...RECURRENCES]).toEqual(EXPECTED_RECURRENCES);
  });

  it('AC1: TASKS_BY_SITE_KIND is the tasks_for_site_kind() list for both kinds', () => {
    expect([...TASKS_BY_SITE_KIND.koti]).toEqual(HOME_TASKS);
    expect([...TASKS_BY_SITE_KIND.toimitila]).toEqual(BUSINESS_TASKS);
  });
});

describe('tasksForSiteKind', () => {
  it('AC2: a home offers exactly the five home tasks, in form order', () => {
    expect([...tasksForSiteKind('koti')]).toEqual(HOME_TASKS);
  });

  it('AC2: a business site offers exactly the five business tasks, in form order', () => {
    expect([...tasksForSiteKind('toimitila')]).toEqual(BUSINESS_TASKS);
  });

  it('AC2 (changed by plan 012): every home task and window washing need only perus', () => {
    expect(TASK_SKILLS.kylpyhuone_sauna).toBe('perus');
    expect(TASK_SKILLS.uuni_jaakaappi).toBe('perus');
    expect(TASK_SKILLS.kaappien_sisapinnat).toBe('perus');
    expect(TASK_SKILLS.ikkunanpesu).toBe('perus');
  });
});

describe('serviceLabel', () => {
  const schedule = (
    recurrence: RegularSchedule['recurrence'],
    isoWeekday: number,
    startLocal: string,
  ): RegularSchedule => ({ recurrence, isoWeekday, startLocal });

  it('AC3: a weekly visit names the recurrence, weekday and time', () => {
    expect(serviceLabel('kotisiivous', schedule('weekly', 1, '09:00'))).toBe(
      'Kotisiivous (vakiokäynti): viikoittain, maanantaisin klo 9.00',
    );
  });

  it('AC3: a biweekly visit at a half hour', () => {
    expect(serviceLabel('kotisiivous', schedule('biweekly', 2, '13:30'))).toBe(
      'Kotisiivous (vakiokäynti): joka toinen viikko, tiistaisin klo 13.30',
    );
  });

  it('AC3: an every-4-weeks visit on Sunday, from a database time with seconds', () => {
    expect(serviceLabel('kotisiivous', schedule('every_4_weeks', 7, '10:00:00'))).toBe(
      'Kotisiivous (vakiokäynti): kuukausittain (4 viikon välein), sunnuntaisin klo 10.00',
    );
  });

  it.each([
    [1, 'maanantaisin'],
    [2, 'tiistaisin'],
    [3, 'keskiviikkoisin'],
    [4, 'torstaisin'],
    [5, 'perjantaisin'],
    [6, 'lauantaisin'],
    [7, 'sunnuntaisin'],
  ])('AC3: ISO weekday %i is "%s"', (isoWeekday, adverb) => {
    expect(serviceLabel('kotisiivous', schedule('weekly', isoWeekday, '09:00:00'))).toBe(
      `Kotisiivous (vakiokäynti): viikoittain, ${adverb} klo 9.00`,
    );
  });

  it.each([
    ['kotisiivous', 'Kotisiivous'],
    ['kertasiivous', 'Kertasiivous'],
    ['muuttosiivous', 'Muuttosiivous'],
    ['ikkunanpesu', 'Ikkunanpesu'],
    ['toimitilasiivous', 'Toimitilasiivous'],
  ] as const)('AC3: %s without a schedule is "%s"', (service, label) => {
    expect(serviceLabel(service, null)).toBe(label);
  });
});
