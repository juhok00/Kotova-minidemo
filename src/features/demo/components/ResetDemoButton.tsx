'use client';

import type { FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { Button } from '@/shared/ui';
import { resetDemo } from '../actions';

export const RESET_CONFIRM_TEXT = 'Palautetaanko demodata? Kaikki tehdyt muutokset poistetaan.';

const MENU_CLASSES =
  'w-full rounded-md px-3 py-2 text-left text-sm text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400 disabled:text-slate-500';

function SubmitButton({ appearance }: { appearance: 'button' | 'menu' }) {
  const { pending } = useFormStatus();
  const label = pending ? 'Palautetaan...' : 'Palauta demodata';
  if (appearance === 'menu') {
    return (
      <button type="submit" disabled={pending} className={MENU_CLASSES}>
        {label}
      </button>
    );
  }
  return (
    <Button type="submit" variant="secondary" disabled={pending}>
      {label}
    </Button>
  );
}

/** Asks first: a reset wipes every change made in the demo. */
export function ResetDemoButton({ appearance = 'button' }: { appearance?: 'button' | 'menu' }) {
  function confirmReset(event: FormEvent<HTMLFormElement>) {
    if (!window.confirm(RESET_CONFIRM_TEXT)) event.preventDefault();
  }
  return (
    <form action={resetDemo} onSubmit={confirmReset} data-tour="reset-demo">
      <SubmitButton appearance={appearance} />
    </form>
  );
}
