'use client';

import type { FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { Button } from '@/shared/ui';
import { resetDemo } from '../actions';

export const RESET_CONFIRM_TEXT = 'Palautetaanko demodata? Kaikki tehdyt muutokset poistetaan.';

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="secondary" disabled={pending}>
      {pending ? 'Palautetaan...' : 'Palauta demodata'}
    </Button>
  );
}

/** Asks first: a reset wipes every change made in the demo. */
export function ResetDemoButton() {
  function confirmReset(event: FormEvent<HTMLFormElement>) {
    if (!window.confirm(RESET_CONFIRM_TEXT)) event.preventDefault();
  }
  return (
    <form action={resetDemo} onSubmit={confirmReset}>
      <SubmitButton />
    </form>
  );
}
