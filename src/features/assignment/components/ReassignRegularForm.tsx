'use client';

import { useActionState, useId } from 'react';
import { formatHelsinkiDateTime } from '@/shared/time';
import { Banner, SubmitButton } from '@/shared/ui';
import { reassignRegularCleaner, type ReassignState } from '../actions';

const INITIAL_STATE: ReassignState = { error: null, result: null };

const inputClasses =
  'mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-sky-700';

/**
 * Hands this booking's regular visit to another cleaner from a date on. The result lists how
 * many visits moved and which kept their cleaner, with the reason.
 */
export function ReassignRegularForm({
  bookingId,
  cleaners,
  today,
}: {
  bookingId: string;
  /** Every cleaner except the current regular cleaner, sorted by name. */
  cleaners: readonly { id: string; name: string }[];
  /** 'YYYY-MM-DD' in Helsinki: the default and earliest date. */
  today: string;
}) {
  const [state, formAction] = useActionState(
    reassignRegularCleaner.bind(null, bookingId),
    INITIAL_STATE,
  );
  const workerId = useId();
  const dateId = useId();

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={workerId} className="text-sm font-medium">
            Uusi vakiosiivooja
          </label>
          <select id={workerId} name="workerId" required defaultValue="" className={inputClasses}>
            <option value="" disabled>
              Valitse siivooja
            </option>
            {cleaners.map((cleaner) => (
              <option key={cleaner.id} value={cleaner.id}>
                {cleaner.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={dateId} className="text-sm font-medium">
            Alkaen
          </label>
          <input
            id={dateId}
            name="fromDate"
            type="date"
            required
            min={today}
            defaultValue={today}
            className={inputClasses}
          />
        </div>
      </div>
      {state.error && <Banner tone="error">{state.error}</Banner>}
      {state.result && (
        <Banner tone="success">
          Vakiosiivooja vaihdettu: {state.result.workerName}. Siirretty {state.result.moved}{' '}
          käyntiä.
          {state.result.kept.length > 0 && (
            <ul className="mt-2 list-disc pl-5">
              {state.result.kept.map((visit) => (
                <li key={visit.start}>
                  Ennallaan: {formatHelsinkiDateTime(new Date(visit.start))} ({visit.reason})
                </li>
              ))}
            </ul>
          )}
        </Banner>
      )}
      <div>
        <SubmitButton label="Vaihda vakiosiivooja" pendingLabel="Vaihdetaan..." />
      </div>
    </form>
  );
}
