'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  startTransition,
  useActionState,
  useState,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  PERUSSIIVOUS_INCLUDES,
  TASK_LABELS,
  tasksForSiteKind,
  type SiteKind,
  type Task,
} from '@/features/matching';
import { Banner, Button, Dialog } from '@/shared/ui';
import { createChangeRequest, type CreateRequestState } from '../actions';
import { isDirty } from '../dirty';
import {
  durationOptionsFor,
  NOTE_MAX_LENGTH,
  START_TIME_OPTIONS,
  type ChangeRequestField,
} from '../schemas';
import type { RequestKind } from '../types';

const INITIAL_STATE: CreateRequestState = { fieldErrors: {}, error: null };
const BACK_PATH = '/asiakas';

const inputClasses =
  'mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-sky-700';

export type ChangeRequestFormDefaults = {
  date: string;
  time: string;
  durationMinutes: number;
  tasks: readonly Task[];
  /** Decides which tasks the form offers. */
  siteKind: SiteKind;
  /** A regular visit can also be skipped. */
  isRegularVisit: boolean;
};

function FieldError({ field, message }: { field: ChangeRequestField; message?: string }) {
  if (!message) return null;
  return (
    <p id={`${field}-error`} className="mt-1 text-sm text-red-700">
      {message}
    </p>
  );
}

/** '0,5 h', '4 h' on the grid; an off-grid length as '6 h 20 min'. */
function durationLabel(minutes: number): string {
  if (minutes % 30 === 0) return `${String(minutes / 60).replace('.', ',')} h`;
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

/**
 * The form keeps its own state (controlled inputs), so the customer's input stays in place when
 * the server returns a validation or database error.
 */
export function ChangeRequestForm({
  bookingId,
  defaults,
  header,
}: {
  bookingId: string;
  defaults: ChangeRequestFormDefaults;
  /** The page heading and booking summary, shown below "Takaisin". */
  header: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(
    createChangeRequest.bind(null, bookingId),
    INITIAL_STATE,
  );
  const [kind, setKind] = useState<RequestKind>('move');
  const [date, setDate] = useState(defaults.date);
  const [time, setTime] = useState(defaults.time);
  const [duration, setDuration] = useState(String(defaults.durationMinutes));
  const [tasks, setTasks] = useState<Task[]>([...defaults.tasks]);
  const [note, setNote] = useState('');
  const errors = state.fieldErrors;
  const router = useRouter();
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const changed = isDirty(
    {
      kind: 'move',
      date: defaults.date,
      time: defaults.time,
      duration: String(defaults.durationMinutes),
      tasks: defaults.tasks,
      note: '',
    },
    { kind, date, time, duration, tasks, note },
  );

  // With unsaved input, "Takaisin" asks first (an in-page dialog: window.confirm is blocked in
  // some embedded browsers and cannot be styled).
  function handleBack(event: MouseEvent<HTMLAnchorElement>) {
    if (!changed) return;
    event.preventDefault();
    setConfirmingLeave(true);
  }

  // React resets a form after an action passed to `action`, which would put the controlled
  // selects back to their first option while the state still shows the old values. Submitting
  // through a transition keeps the customer's input in place after a server error.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  function describedBy(field: ChangeRequestField): string | undefined {
    return errors[field] ? `${field}-error` : undefined;
  }

  function toggleTask(task: Task) {
    setTasks((current) =>
      current.includes(task) ? current.filter((item) => item !== task) : [...current, task],
    );
  }

  return (
    <>
      <Link
        href={BACK_PATH}
        onClick={handleBack}
        className="self-start font-medium text-sky-800 underline"
      >
        Takaisin
      </Link>
      <Dialog
        open={confirmingLeave}
        onClose={() => setConfirmingLeave(false)}
        title="Hylätäänkö muutokset?"
      >
        <p className="text-sm text-slate-700">
          Muutospyyntöä ei ole lähetetty. Jos palaat takaisin, täyttämäsi tiedot häviävät.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => router.push(BACK_PATH)}>
            Hylkää ja palaa
          </Button>
          <Button onClick={() => setConfirmingLeave(false)}>Jatka muokkausta</Button>
        </div>
      </Dialog>
      {header}
      <form
        onSubmit={handleSubmit}
        noValidate
        data-tour="change-form"
        className="flex flex-col gap-5"
      >
        {state.error && <Banner tone="error">{state.error}</Banner>}

        <fieldset>
          <legend className="text-sm font-medium">Mitä haluat muuttaa?</legend>
          <div className="mt-2 flex flex-wrap gap-4">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="kind"
                value="move"
                checked={kind === 'move'}
                onChange={() => setKind('move')}
              />
              Siirrä toiseen aikaan
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="kind"
                value="scope"
                checked={kind === 'scope'}
                onChange={() => setKind('scope')}
              />
              Muuta kestoa tai tehtäviä
            </label>
            {defaults.isRegularVisit && (
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="kind"
                  value="skip"
                  checked={kind === 'skip'}
                  onChange={() => setKind('skip')}
                />
                Jätä tämä käynti väliin
              </label>
            )}
          </div>
          <FieldError field="kind" message={errors.kind} />
        </fieldset>

        {kind === 'skip' ? (
          <p className="text-sm text-slate-700">
            Käynti jätetään väliin, kun työnjohto hyväksyy pyynnön. Muut vakiokäynnit jatkuvat
            ennallaan.
          </p>
        ) : kind === 'move' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="date" className="text-sm font-medium">
                Uusi päivä
              </label>
              <input
                id="date"
                name="date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                aria-invalid={Boolean(errors.date)}
                aria-describedby={describedBy('date')}
                className={inputClasses}
              />
              <FieldError field="date" message={errors.date} />
            </div>
            <div>
              <label htmlFor="time" className="text-sm font-medium">
                Aloitusaika (Suomen aikaa)
              </label>
              <select
                id="time"
                name="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                aria-invalid={Boolean(errors.time)}
                aria-describedby={describedBy('time')}
                className={inputClasses}
              >
                {START_TIME_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option.replace(':', '.')}
                  </option>
                ))}
              </select>
              <FieldError field="time" message={errors.time} />
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div>
              <label htmlFor="duration" className="text-sm font-medium">
                Kesto
              </label>
              <select
                id="duration"
                name="duration"
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
                aria-invalid={Boolean(errors.duration)}
                aria-describedby={describedBy('duration')}
                className={inputClasses}
              >
                {durationOptionsFor(defaults.durationMinutes).map((minutes) => (
                  <option key={minutes} value={String(minutes)}>
                    {durationLabel(minutes)}
                    {minutes === defaults.durationMinutes ? ' (nykyinen)' : ''}
                  </option>
                ))}
              </select>
              <FieldError field="duration" message={errors.duration} />
            </div>
            <fieldset aria-describedby={describedBy('tasks')}>
              <legend className="text-sm font-medium">Tehtävät</legend>
              <div className="mt-2 flex flex-col gap-2">
                {tasksForSiteKind(defaults.siteKind).map((task) => (
                  <label key={task} className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      name="tasks"
                      value={task}
                      checked={tasks.includes(task)}
                      onChange={() => toggleTask(task)}
                      className="mt-1"
                    />
                    <span>
                      {TASK_LABELS[task]}
                      {defaults.siteKind === 'koti' && task === 'perussiivous' && (
                        <span className="block text-sm text-slate-600">
                          Sisältää: {PERUSSIIVOUS_INCLUDES}
                        </span>
                      )}
                    </span>
                  </label>
                ))}
              </div>
              <FieldError field="tasks" message={errors.tasks} />
            </fieldset>
          </div>
        )}

        <div>
          <label htmlFor="note" className="text-sm font-medium">
            Lisätietoa (vapaaehtoinen)
          </label>
          <textarea
            id="note"
            name="note"
            rows={3}
            maxLength={NOTE_MAX_LENGTH}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            aria-invalid={Boolean(errors.note)}
            aria-describedby={describedBy('note')}
            className={inputClasses}
          />
          <FieldError field="note" message={errors.note} />
        </div>

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? 'Lähetetään...' : 'Lähetä muutospyyntö'}
          </Button>
        </div>
      </form>
    </>
  );
}
