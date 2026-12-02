// AC13: the four seed scenarios of plan 002, rebuilt as plain inputs with a fixed now.
// now = Wed 2026-12-02 08:00 Helsinki, so D = 2026-12-02 and T = 08:00. The ISO week is
// Mon 2026-11-30 to Sun 2026-12-06. Winter time, UTC+2.
import { describe, expect, it } from 'vitest';
import {
  findAlternativeSlots,
  rankCandidates,
  type MatchRequest,
  type Qualification,
  type RankingResult,
  type Skill,
  type WorkerData,
  type WorkerShift,
} from './index';

const NOW = new Date('2026-12-02T08:00:00+02:00');
const t = (day: string, clock: string) => new Date(`2026-${day}T${clock}:00+02:00`);
const r = (day: string, from: string, to: string, endDay = day) => ({
  start: t(day, from),
  end: t(endDay, to),
});

const SITES = {
  kitchen: { id: 'kitchen', area: 'Keskusta', requiredQualifications: ['hygieniapassi'] },
  office: { id: 'office', area: 'Pasila', requiredQualifications: [] },
  kitchen2: { id: 'kitchen2', area: 'Itäkeskus', requiredQualifications: ['hygieniapassi'] },
  espoo: { id: 'espoo', area: 'Espoo', requiredQualifications: [] },
  care: { id: 'care', area: 'Itäkeskus', requiredQualifications: ['rokotussuoja_48'] },
  warehouse: { id: 'warehouse', area: 'Pasila', requiredQualifications: ['tyoturvallisuuskortti'] },
  agency: { id: 'agency', area: 'Keskusta', requiredQualifications: ['turvallisuusselvitys'] },
} satisfies Record<string, MatchRequest['site']>;

type SiteKey = keyof typeof SITES;
const s = (
  bookingId: string,
  site: SiteKey,
  day: string,
  from: string,
  to: string,
): WorkerShift => ({
  bookingId,
  siteId: SITES[site].id,
  area: SITES[site].area,
  range: r(day, from, to),
});

const days = (count: number, startLocal: string, endLocal: string) =>
  Array.from({ length: count }, (_, i) => ({ isoWeekday: i + 1, startLocal, endLocal }));

function w(
  id: string,
  name: string,
  skills: Skill[],
  qualifications: Qualification[],
  contractMinutesPerWeek: number,
  availability: ReturnType<typeof days>,
  extra: Partial<WorkerData> = {},
): WorkerData {
  return {
    id,
    name,
    skills,
    qualifications,
    contractMinutesPerWeek,
    availability,
    reserveSlots: [],
    absences: [],
    shifts: [],
    ...extra,
  };
}

const WORKERS: WorkerData[] = [
  w(
    'aino',
    'Aino Laine',
    ['perus', 'keittio'],
    ['hygieniapassi'],
    1800,
    days(7, '07:00', '19:00'),
    {
      shifts: [
        s('past-a1', 'kitchen', '11-18', '09:00', '12:00'),
        s('past-a2', 'kitchen', '11-25', '09:00', '12:00'),
        s('fut-a', 'kitchen', '12-08', '14:00', '17:00'),
      ],
    },
  ),
  w(
    'mikko',
    'Mikko Virta',
    ['perus', 'keittio'],
    ['hygieniapassi'],
    2250,
    days(7, '07:00', '17:00'),
    {
      shifts: [
        s('s1', 'kitchen', '12-05', '09:00', '12:00'),
        s('s1-other', 'kitchen2', '12-06', '12:00', '14:00'),
      ],
    },
  ),
  w('sanna', 'Sanna Koski', ['perus', 'keittio'], [], 2250, days(7, '07:00', '21:00'), {
    shifts: [
      s('past-s', 'office', '11-25', '08:00', '10:00'),
      s('fut-s', 'office', '12-07', '09:00', '11:00'),
      s('s2', 'office', '12-02', '12:00', '14:00'),
    ],
  }),
  w(
    'timo',
    'Timo Niemi',
    ['perus', 'ikkunat'],
    ['tyoturvallisuuskortti'],
    2250,
    days(7, '07:00', '23:00'),
    {
      shifts: [
        s('s3', 'espoo', '12-02', '13:00', '15:00'),
        s('s3-next', 'warehouse', '12-02', '16:15', '18:15'),
      ],
    },
  ),
  w('laura', 'Laura Salo', ['perus', 'ikkunat', 'lattiat'], [], 1200, days(5, '08:00', '16:00'), {
    reserveSlots: [r('12-02', '12:00', '18:00')],
    shifts: ['11-30', '12-01', '12-03', '12-04'].map((day) =>
      s(`fill-l-${day}`, 'espoo', day, '08:00', '13:30'),
    ),
  }),
  w(
    'elina',
    'Elina Harju',
    ['perus', 'ikkunat', 'desinfiointi'],
    ['rokotussuoja_48'],
    2250,
    days(7, '07:00', '22:00'),
    {
      shifts: [s('s4-other', 'office', '12-04', '11:00', '15:00')],
    },
  ),
  w(
    'hanna',
    'Hanna Lehto',
    ['perus', 'lattiat'],
    ['rokotussuoja_48'],
    1800,
    days(5, '07:00', '15:00'),
    {
      shifts: [
        s('past-h', 'care', '11-25', '10:00', '13:00'),
        s('s4', 'care', '12-04', '10:00', '13:00'),
      ],
    },
  ),
  w(
    'pekka',
    'Pekka Mäki',
    ['perus', 'keittio', 'desinfiointi'],
    ['hygieniapassi', 'rokotussuoja_48'],
    1200,
    days(7, '07:00', '19:00'),
    {
      absences: [{ range: r('12-06', '00:00', '00:00', '12-07'), reason: 'loma' }],
      shifts: ['11-30', '12-01', '12-02'].map((day) =>
        s(`fill-p-${day}`, 'kitchen2', day, '08:00', '14:20'),
      ),
    },
  ),
  w(
    'jussi',
    'Jussi Aalto',
    ['perus', 'keittio'],
    ['hygieniapassi', 'turvallisuusselvitys'],
    1800,
    days(7, '08:00', '18:00'),
    {
      shifts: ['11-30', '12-01'].map((day) => s(`fill-j-${day}`, 'agency', day, '08:00', '14:00')),
    },
  ),
];

const SCENARIO_1: MatchRequest = {
  bookingId: 's1',
  site: SITES.kitchen,
  range: r('12-06', '13:00', '16:00'),
  tasks: ['keittiosiivous', 'perussiivous'],
  currentWorkerId: 'mikko',
  urgency: 'advance',
  now: NOW,
};
const SCENARIO_2: MatchRequest = {
  bookingId: 's2',
  site: SITES.office,
  range: r('12-02', '12:00', '15:00'),
  tasks: ['perussiivous'],
  currentWorkerId: 'sanna',
  urgency: 'short_notice',
  now: NOW,
};
const SCENARIO_3: MatchRequest = {
  bookingId: 's3',
  site: SITES.espoo,
  range: r('12-02', '13:00', '16:00'),
  tasks: ['perussiivous', 'ikkunanpesu'],
  currentWorkerId: 'timo',
  urgency: 'short_notice',
  now: NOW,
};
const SCENARIO_4: MatchRequest = {
  bookingId: 's4',
  site: SITES.care,
  range: r('12-04', '10:00', '13:00'),
  tasks: ['perussiivous', 'tehodesinfiointi'],
  currentWorkerId: 'hanna',
  urgency: 'advance',
  now: NOW,
};

const near = (result: RankingResult, id: string) => {
  const hit = result.nearMatches.find((c) => c.workerId === id);
  if (!hit) throw new Error(`${id} is not a near-match`);
  return hit;
};
const nearCodes = (result: RankingResult, id: string) =>
  near(result, id).violations.map((v) => v.code);

describe('AC13: seed scenarios', () => {
  it('AC13: scenario 1, Aino first; Sanna, Pekka and Mikko are near-matches for the right reasons', () => {
    const result = rankCandidates(SCENARIO_1, WORKERS);
    expect(result.eligible[0].workerId).toBe('aino');
    expect(result.eligible[0].explanation).toContain('Kohde tuttu (2 aiempaa käyntiä)');
    expect(nearCodes(result, 'sanna')).toContain('missing_qualification');
    expect(near(result, 'sanna').explanation).toContain(
      'Puuttuu pätevyys: hygieniapassi (asiakkaan vaatimus)',
    );
    expect(nearCodes(result, 'pekka')).toEqual(expect.arrayContaining(['absent', 'over_contract']));
    expect(near(result, 'pekka').explanation).toContain('Poissa: loma');
    expect(nearCodes(result, 'mikko')).toContain('overlap');
    expect(near(result, 'mikko').explanation).toContain(
      'Päällekkäinen vuoro klo 12.00 alkaen (Itäkeskus)',
    );
  });

  it('AC13: scenario 2, Sanna is first as the current cleaner', () => {
    const result = rankCandidates(SCENARIO_2, WORKERS);
    expect(result.eligible[0].workerId).toBe('sanna');
    expect(result.eligible[0].explanation).toContain('Nykyinen siivooja');
  });

  it('AC13: scenario 3, Laura first from the reserve; Timo is an overridable travel near-match', () => {
    const result = rankCandidates(SCENARIO_3, WORKERS);
    expect(result.eligible[0].workerId).toBe('laura');
    expect(result.eligible[0].inReserve).toBe(true);
    expect(
      result.eligible[0].explanation.some((line) =>
        line.startsWith('Lisätyö, ilmoittautunut reserviin'),
      ),
    ).toBe(true);

    const timo = near(result, 'timo');
    expect(timo.violations.map((v) => v.code)).toEqual(['travel_buffer']);
    expect(timo.canOverride).toBe(true);
    expect(timo.explanation[0]).toBe(
      'Siirtymäaika liian lyhyt: seuraava vuoro alkaa klo 16.15 (Pasila), väliä 15 min, vaaditaan 30 min',
    );
  });

  it('AC13: scenario 4, nobody eligible; Pekka overridable, Elina not; alternatives exist', () => {
    const result = rankCandidates(SCENARIO_4, WORKERS);
    expect(result.eligible).toEqual([]);

    const pekka = near(result, 'pekka');
    expect(pekka.violations.map((v) => v.code)).toEqual(['over_contract']);
    expect(pekka.canOverride).toBe(true);

    const elina = near(result, 'elina');
    expect(elina.violations.map((v) => v.code)).toContain('overlap');
    expect(elina.canOverride).toBe(false);

    // Elina is free on the same morning (07:30 leaves exactly 30 min before her 11:00 Pasila
    // shift; 08:00 would not) and after 15:30.
    const slots = findAlternativeSlots(SCENARIO_4, WORKERS);
    expect(slots).toEqual([
      { start: t('12-04', '07:30'), end: t('12-04', '10:30'), bestWorkerId: 'elina' },
      { start: t('12-04', '07:00'), end: t('12-04', '10:00'), bestWorkerId: 'elina' },
      { start: t('12-04', '15:30'), end: t('12-04', '18:30'), bestWorkerId: 'elina' },
    ]);
  });

  it('AC11, AC13: no explanation in any scenario is empty or contains an em or en dash', () => {
    for (const scenario of [SCENARIO_1, SCENARIO_2, SCENARIO_3, SCENARIO_4]) {
      const result = rankCandidates(scenario, WORKERS);
      for (const candidate of [...result.eligible, ...result.nearMatches]) {
        expect(candidate.explanation.length).toBeGreaterThan(0);
        expect(candidate.explanation.join('\n')).not.toMatch(/[–—]/);
      }
    }
  });
});
