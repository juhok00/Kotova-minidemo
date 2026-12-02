'use client';

import { useActionState } from 'react';
import { Banner, Button } from '@/shared/ui';
import { submitAccessCode, type AccessFormState } from '../actions';

const INITIAL_STATE: AccessFormState = { error: null };

export function AccessForm() {
  const [state, formAction, pending] = useActionState(submitAccessCode, INITIAL_STATE);
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <label htmlFor="access-code" className="text-sm font-medium">
        Pääsykoodi
      </label>
      <input
        id="access-code"
        name="code"
        type="password"
        autoComplete="off"
        required
        aria-describedby={state.error ? 'access-error' : undefined}
        className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-sky-700"
      />
      {state.error && (
        <div id="access-error">
          <Banner tone="error">{state.error}</Banner>
        </div>
      )}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? 'Tarkistetaan...' : 'Jatka'}
        </Button>
      </div>
    </form>
  );
}
