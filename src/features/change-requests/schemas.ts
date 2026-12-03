import { z } from 'zod';
import {
  TASKS,
  tasksForSiteKind,
  type RegularSchedule,
  type SiteKind,
  type Task,
} from '@/features/matching';
import { helsinkiDateTimeFromInput } from '@/shared/time';
import type { ChangeRequestInput } from './types';

/** Start times offered for a move: every 30 min from 07:00 to 21:00 Helsinki time. */
export const START_TIME_OPTIONS: readonly string[] = Array.from({ length: 29 }, (_, index) => {
  const minutes = 7 * 60 + index * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
});

/** Durations offered for a scope change: 30 min to 12 h in 30 min steps (database limits). */
export const DURATION_OPTIONS: readonly number[] = Array.from(
  { length: 24 },
  (_, index) => (index + 1) * 30,
);

/**
 * The durations the form offers for a booking: the grid, plus the booking's current length when
 * it is off the grid (for example 6 h 20 min), so "keep the current length" is always possible.
 */
export function durationOptionsFor(currentMinutes: number): number[] {
  if (DURATION_OPTIONS.includes(currentMinutes)) return [...DURATION_OPTIONS];
  return [...DURATION_OPTIONS, currentMinutes].sort((a, b) => a - b);
}

export const NOTE_MAX_LENGTH = 1000;

export const FORM_MESSAGES = {
  kind: 'Valitse, mitä haluat muuttaa.',
  notRegularVisit: 'Tätä varausta ei voi jättää väliin.',
  date: 'Valitse päivä.',
  time: 'Valitse aloitusaika listasta.',
  past: 'Uuden ajan pitää olla tulevaisuudessa.',
  sameStart: 'Uusi aika on sama kuin nykyinen.',
  duration: 'Valitse kesto listasta.',
  noTasks: 'Valitse vähintään yksi tehtävä.',
  unknownTask: 'Tuntematon tehtävä.',
  wrongSiteKind: 'Tehtävä ei kuulu tämän kohteen palveluihin.',
  nothingChanged: 'Muuta kestoa tai tehtäviä.',
  note: `Lisätieto saa olla enintään ${NOTE_MAX_LENGTH} merkkiä.`,
} as const;

export type ChangeRequestField = 'kind' | 'date' | 'time' | 'duration' | 'tasks' | 'note';
export type ChangeRequestFieldErrors = Partial<Record<ChangeRequestField, string>>;

export type ParseResult =
  { ok: true; data: ChangeRequestInput } | { ok: false; fieldErrors: ChangeRequestFieldErrors };

type BookingForForm = {
  range: { start: Date; end: Date };
  tasks: readonly Task[];
  /** Homes and business sites offer different tasks. */
  siteKind: SiteKind;
  /** Set for a booking generated from a regular visit; only those can be skipped. */
  schedule?: RegularSchedule | null;
};

const MINUTE_MS = 60_000;

const rawSchema = z.object({
  kind: z.enum(['move', 'scope', 'skip'], { error: FORM_MESSAGES.kind }),
  date: z.string(),
  time: z.string(),
  duration: z.string(),
  tasks: z.array(z.string()),
  note: z.string().trim().max(NOTE_MAX_LENGTH, FORM_MESSAGES.note),
});

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

function isTask(value: string): value is Task {
  return (TASKS as readonly string[]).includes(value);
}

/** Selected tasks without duplicates, in the fixed TASKS order. */
function normalizeTasks(tasks: readonly Task[]): Task[] {
  return TASKS.filter((task) => tasks.includes(task));
}

function sameTasks(a: readonly Task[], b: readonly Task[]): boolean {
  const left = normalizeTasks(a);
  const right = normalizeTasks(b);
  return left.length === right.length && left.every((task, index) => task === right[index]);
}

function parseMove(
  date: string,
  time: string,
  booking: BookingForForm,
  now: Date,
): { start: Date } | { errors: ChangeRequestFieldErrors } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { errors: { date: FORM_MESSAGES.date } };
  if (!START_TIME_OPTIONS.includes(time)) return { errors: { time: FORM_MESSAGES.time } };
  const start = helsinkiDateTimeFromInput(date, time);
  if (!start) return { errors: { date: FORM_MESSAGES.date } };
  if (start.getTime() <= now.getTime()) return { errors: { date: FORM_MESSAGES.past } };
  if (start.getTime() === booking.range.start.getTime()) {
    return { errors: { date: FORM_MESSAGES.sameStart } };
  }
  return { start };
}

function parseScope(
  duration: string,
  taskValues: readonly string[],
  booking: BookingForForm,
): { minutes: number | null; tasks: Task[] | null } | { errors: ChangeRequestFieldErrors } {
  const currentMinutes = (booking.range.end.getTime() - booking.range.start.getTime()) / MINUTE_MS;
  const minutes = Number(duration);
  if (!/^\d+$/.test(duration) || !durationOptionsFor(currentMinutes).includes(minutes)) {
    return { errors: { duration: FORM_MESSAGES.duration } };
  }
  if (taskValues.some((value) => !isTask(value))) {
    return { errors: { tasks: FORM_MESSAGES.unknownTask } };
  }
  const tasks = normalizeTasks(taskValues.filter(isTask));
  const offered = tasksForSiteKind(booking.siteKind);
  if (tasks.some((task) => !offered.includes(task))) {
    return { errors: { tasks: FORM_MESSAGES.wrongSiteKind } };
  }
  if (tasks.length === 0) return { errors: { tasks: FORM_MESSAGES.noTasks } };

  const durationChanged = minutes !== currentMinutes;
  const tasksChanged = !sameTasks(tasks, booking.tasks);
  if (!durationChanged && !tasksChanged)
    return { errors: { duration: FORM_MESSAGES.nothingChanged } };

  // Only the changed field is sent; null keeps the booking's current value (assign_shift rule).
  return { minutes: durationChanged ? minutes : null, tasks: tasksChanged ? tasks : null };
}

/**
 * Validates the change request form against the booking it is about. Dates and times are
 * Helsinki wall-clock values, so the result does not depend on the browser or server zone.
 */
export function parseChangeRequestForm(
  formData: FormData,
  booking: BookingForForm,
  now: Date,
): ParseResult {
  const raw = rawSchema.safeParse({
    kind: text(formData, 'kind'),
    date: text(formData, 'date'),
    time: text(formData, 'time'),
    duration: text(formData, 'duration'),
    tasks: formData.getAll('tasks').filter((value) => typeof value === 'string'),
    note: text(formData, 'note'),
  });
  if (!raw.success) {
    const fieldErrors: ChangeRequestFieldErrors = {};
    for (const issue of raw.error.issues) {
      const field = issue.path[0] as ChangeRequestField;
      fieldErrors[field] ??= issue.message;
    }
    return { ok: false, fieldErrors };
  }

  const { kind, date, time, duration, tasks, note } = raw.data;
  if (kind === 'skip') {
    if (!booking.schedule)
      return { ok: false, fieldErrors: { kind: FORM_MESSAGES.notRegularVisit } };
    return {
      ok: true,
      data: {
        kind,
        requestedStart: null,
        requestedDurationMinutes: null,
        requestedTasks: null,
        customerNote: note,
      },
    };
  }
  if (kind === 'move') {
    const move = parseMove(date, time, booking, now);
    if ('errors' in move) return { ok: false, fieldErrors: move.errors };
    return {
      ok: true,
      data: {
        kind,
        requestedStart: move.start,
        requestedDurationMinutes: null,
        requestedTasks: null,
        customerNote: note,
      },
    };
  }

  const scope = parseScope(duration, tasks, booking);
  if ('errors' in scope) return { ok: false, fieldErrors: scope.errors };
  return {
    ok: true,
    data: {
      kind,
      requestedStart: null,
      requestedDurationMinutes: scope.minutes,
      requestedTasks: scope.tasks,
      customerNote: note,
    },
  };
}
