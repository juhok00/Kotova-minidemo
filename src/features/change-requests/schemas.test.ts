import { describe, expect, it } from 'vitest';
import type { Task } from '@/features/matching';
import {
  DURATION_OPTIONS,
  durationOptionsFor,
  parseChangeRequestForm,
  type ParseResult,
} from './schemas';

const NOW = new Date('2026-12-02T10:00:00Z');

// Tuesday 8.12.2026 9.00 to 12.00 Helsinki (UTC+2), 3 h.
const BOOKING = {
  range: { start: new Date('2026-12-08T07:00:00Z'), end: new Date('2026-12-08T10:00:00Z') },
  tasks: ['perussiivous', 'keittiosiivous'] as Task[],
  siteKind: 'toimitila' as const,
};

type Fields = Record<string, string | string[]>;

function form(fields: Fields): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    for (const item of Array.isArray(value) ? value : [value]) data.append(name, item);
  }
  return data;
}

function parse(fields: Fields, now: Date = NOW): ParseResult {
  return parseChangeRequestForm(form(fields), BOOKING, now);
}

function errorsOf(result: ParseResult) {
  expect(result.ok).toBe(false);
  return result.ok ? {} : result.fieldErrors;
}

function dataOf(result: ParseResult) {
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.fieldErrors)}`);
  return result.data;
}

const move = (date: string, time: string, extra: Fields = {}) =>
  parse({ kind: 'move', date, time, ...extra });

const scope = (duration: string, tasks: string[], extra: Fields = {}) =>
  parse({ kind: 'scope', duration, tasks, ...extra });

describe('parseChangeRequestForm: move', () => {
  it('AC8: a future Helsinki date and grid time give the right UTC instant (winter, UTC+2)', () => {
    const data = dataOf(move('2026-12-10', '13:30', { note: '  Ovikoodi muuttunut ' }));
    expect(data).toEqual({
      kind: 'move',
      requestedStart: new Date('2026-12-10T11:30:00Z'),
      requestedDurationMinutes: null,
      requestedTasks: null,
      customerNote: 'Ovikoodi muuttunut',
    });
  });

  it('AC8: the spring DST date uses summer time (UTC+3)', () => {
    // Clocks go forward on Sunday 28.3.2027 at 03:00.
    expect(dataOf(move('2027-03-28', '07:00')).requestedStart).toEqual(
      new Date('2027-03-28T04:00:00Z'),
    );
    expect(dataOf(move('2027-03-27', '07:00')).requestedStart).toEqual(
      new Date('2027-03-27T05:00:00Z'),
    );
  });

  it('AC8: the autumn DST date uses winter time (UTC+2)', () => {
    // Clocks go back on Sunday 31.10.2027 at 04:00.
    expect(dataOf(move('2027-10-31', '07:00')).requestedStart).toEqual(
      new Date('2027-10-31T05:00:00Z'),
    );
    expect(dataOf(move('2027-10-30', '07:00')).requestedStart).toEqual(
      new Date('2027-10-30T04:00:00Z'),
    );
  });

  it('AC8: 07:00 and 21:00 are on the grid', () => {
    expect(dataOf(move('2026-12-10', '07:00')).requestedStart).toEqual(
      new Date('2026-12-10T05:00:00Z'),
    );
    expect(dataOf(move('2026-12-10', '21:00')).requestedStart).toEqual(
      new Date('2026-12-10T19:00:00Z'),
    );
  });

  it('AC8: times off the grid are rejected with a Finnish message', () => {
    for (const time of ['21:30', '06:30', '09:15', '9:00', '']) {
      expect(errorsOf(move('2026-12-10', time)).time).toBe('Valitse aloitusaika listasta.');
    }
  });

  it('AC8: a missing or malformed date is rejected', () => {
    expect(errorsOf(move('', '09:00')).date).toBe('Valitse päivä.');
    expect(errorsOf(move('10.12.2026', '09:00')).date).toBe('Valitse päivä.');
  });

  it('AC8: a date that does not exist is rejected', () => {
    expect(errorsOf(move('2027-02-30', '09:00')).date).toBe('Valitse päivä.');
  });

  it('AC8: a time in the past is rejected', () => {
    expect(errorsOf(move('2026-12-01', '09:00')).date).toBe(
      'Uuden ajan pitää olla tulevaisuudessa.',
    );
  });

  it('AC8: a time exactly now is rejected, one slot later is accepted', () => {
    const now = new Date('2026-12-10T07:00:00Z'); // 9.00 Helsinki
    expect(errorsOf(parse({ kind: 'move', date: '2026-12-10', time: '09:00' }, now)).date).toBe(
      'Uuden ajan pitää olla tulevaisuudessa.',
    );
    expect(parse({ kind: 'move', date: '2026-12-10', time: '09:30' }, now).ok).toBe(true);
  });

  it("AC8: the booking's own current start is rejected", () => {
    expect(errorsOf(move('2026-12-08', '09:00')).date).toBe('Uusi aika on sama kuin nykyinen.');
  });
});

describe('parseChangeRequestForm: scope', () => {
  it('AC9: only a changed duration sends the duration and null tasks', () => {
    const data = dataOf(scope('240', ['perussiivous', 'keittiosiivous']));
    expect(data).toEqual({
      kind: 'scope',
      requestedStart: null,
      requestedDurationMinutes: 240,
      requestedTasks: null,
      customerNote: '',
    });
  });

  it('AC9: only changed tasks send the tasks and a null duration', () => {
    const data = dataOf(scope('180', ['perussiivous', 'ikkunanpesu']));
    expect(data.requestedDurationMinutes).toBeNull();
    expect(data.requestedTasks).toHaveLength(2);
    expect(new Set(data.requestedTasks)).toEqual(new Set(['perussiivous', 'ikkunanpesu']));
  });

  it('AC9: both changed sends both', () => {
    const data = dataOf(scope('120', ['ikkunanpesu']));
    expect(data.requestedDurationMinutes).toBe(120);
    expect(data.requestedTasks).toEqual(['ikkunanpesu']);
  });

  it('AC9: the same duration and the same tasks in another order is "nothing changed"', () => {
    const errors = errorsOf(scope('180', ['keittiosiivous', 'perussiivous']));
    expect(Object.values(errors)).toContain('Muuta kestoa tai tehtäviä.');

    // The booking's stored order may differ from the form's order too.
    const reversed = { ...BOOKING, tasks: ['keittiosiivous', 'perussiivous'] as Task[] };
    const result = parseChangeRequestForm(
      form({ kind: 'scope', duration: '180', tasks: ['perussiivous', 'keittiosiivous'] }),
      reversed,
      NOW,
    );
    expect(Object.values(errorsOf(result))).toContain('Muuta kestoa tai tehtäviä.');
  });

  it('AC9: duplicate tasks are treated as one', () => {
    const errors = errorsOf(scope('180', ['perussiivous', 'keittiosiivous', 'perussiivous']));
    expect(Object.values(errors)).toContain('Muuta kestoa tai tehtäviä.');

    const data = dataOf(scope('180', ['ikkunanpesu', 'ikkunanpesu']));
    expect(data.requestedTasks).toEqual(['ikkunanpesu']);
  });

  it('AC9: no tasks is rejected', () => {
    expect(errorsOf(scope('240', [])).tasks).toBe('Valitse vähintään yksi tehtävä.');
  });

  it('AC9: an unknown task value is rejected', () => {
    expect(errorsOf(scope('240', ['perussiivous', 'autonpesu'])).tasks).toBe('Tuntematon tehtävä.');
  });

  it('AC9: durations off the 30 min grid or outside 30 min to 12 h are rejected', () => {
    for (const duration of ['45', '0', '750', '-30', '', 'abc', '90.0']) {
      expect(errorsOf(scope(duration, ['ikkunanpesu'])).duration).toBe('Valitse kesto listasta.');
    }
  });

  it('AC9: 30 min and 12 h are the accepted limits', () => {
    expect(dataOf(scope('30', BOOKING.tasks)).requestedDurationMinutes).toBe(30);
    expect(dataOf(scope('720', BOOKING.tasks)).requestedDurationMinutes).toBe(720);
  });
});

// Thursday 10.12.2026 8.00 Helsinki, 380 min (6 h 20 min): off the 30 min grid, like the seeded
// kitchen bookings.
const OFF_GRID_BOOKING = {
  range: { start: new Date('2026-12-10T06:00:00Z'), end: new Date('2026-12-10T12:20:00Z') },
  tasks: ['perussiivous', 'keittiosiivous'] as Task[],
  siteKind: 'toimitila' as const,
};

const offGridScope = (duration: string, tasks: string[]) =>
  parseChangeRequestForm(form({ kind: 'scope', duration, tasks }), OFF_GRID_BOOKING, NOW);

describe('durationOptionsFor (review: off-grid booking length)', () => {
  it('AC9: an on-grid current length adds no extra option', () => {
    expect(durationOptionsFor(180)).toEqual([...DURATION_OPTIONS]);
  });

  it('AC9: an off-grid current length is offered in order next to the grid', () => {
    const options = durationOptionsFor(380);
    expect(options).toContain(380);
    expect(options.filter((minutes) => minutes !== 380)).toEqual([...DURATION_OPTIONS]);
    expect(options).toEqual([...options].sort((a, b) => a - b));
  });
});

describe('parseChangeRequestForm: scope on an off-grid booking (review)', () => {
  it('AC9: keeping the current off-grid length and changing only tasks sends a null duration', () => {
    const data = dataOf(offGridScope('380', ['perussiivous', 'keittiosiivous', 'ikkunanpesu']));
    expect(data.requestedDurationMinutes).toBeNull();
    expect(data.requestedTasks).toEqual(
      expect.arrayContaining(['perussiivous', 'keittiosiivous', 'ikkunanpesu']),
    );
    expect(data.requestedTasks).toHaveLength(3);
  });

  it('AC9: the current off-grid length with the same tasks is "nothing changed"', () => {
    const errors = errorsOf(offGridScope('380', ['keittiosiivous', 'perussiivous']));
    expect(Object.values(errors)).toContain('Muuta kestoa tai tehtäviä.');
  });

  it('AC9: another off-grid length is still rejected', () => {
    expect(errorsOf(offGridScope('370', ['perussiivous'])).duration).toBe(
      'Valitse kesto listasta.',
    );
  });

  it('AC9: changing an off-grid booking to a grid length sends that length', () => {
    const data = dataOf(offGridScope('360', OFF_GRID_BOOKING.tasks));
    expect(data.requestedDurationMinutes).toBe(360);
    expect(data.requestedTasks).toBeNull();
  });
});

describe('parseChangeRequestForm: common fields', () => {
  it('AC9: a note over 1000 characters is rejected, exactly 1000 is accepted', () => {
    expect(errorsOf(scope('240', BOOKING.tasks, { note: 'a'.repeat(1001) })).note).toBe(
      'Lisätieto saa olla enintään 1000 merkkiä.',
    );
    expect(
      dataOf(scope('240', BOOKING.tasks, { note: 'a'.repeat(1000) })).customerNote,
    ).toHaveLength(1000);
  });

  it('AC9: a missing or unknown kind is rejected', () => {
    expect(errorsOf(parse({ date: '2026-12-10', time: '09:00' })).kind).toBe(
      'Valitse, mitä haluat muuttaa.',
    );
    expect(errorsOf(parse({ kind: 'cancel' })).kind).toBe('Valitse, mitä haluat muuttaa.');
  });
});

// Plan 011: the form offers only the tasks of the site's kind.
const HOME_BOOKING = {
  range: BOOKING.range,
  tasks: ['perussiivous'] as Task[],
  siteKind: 'koti' as const,
};

const homeScope = (tasks: string[]) =>
  parseChangeRequestForm(form({ kind: 'scope', duration: '180', tasks }), HOME_BOOKING, NOW);

describe('parseChangeRequestForm: tasks by site kind (plan 011)', () => {
  it('AC8: a business task on a home is rejected with the site-kind message', () => {
    expect(errorsOf(homeScope(['perussiivous', 'lattianhoito'])).tasks).toBe(
      'Tehtävä ei kuulu tämän kohteen palveluihin.',
    );
  });

  it('AC8: a home task on a business site is rejected with the site-kind message', () => {
    expect(errorsOf(scope('180', ['perussiivous', 'kylpyhuone_sauna'])).tasks).toBe(
      'Tehtävä ei kuulu tämän kohteen palveluihin.',
    );
  });

  it('AC8: home tasks on a home are accepted', () => {
    expect(dataOf(homeScope(['perussiivous', 'kylpyhuone_sauna'])).requestedTasks).toEqual([
      'perussiivous',
      'kylpyhuone_sauna',
    ]);
  });
});
