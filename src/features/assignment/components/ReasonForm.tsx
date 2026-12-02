'use client';

import { startTransition, useActionState, useId, useState, type FormEvent } from 'react';
import { Banner, Button } from '@/shared/ui';
import type { ReasonFormState } from '../actions';
import { REASON_MAX_LENGTH } from '../rules';

const INITIAL_STATE: ReasonFormState = { error: null };

type ReasonFormProps = {
  action: (previous: ReasonFormState, formData: FormData) => Promise<ReasonFormState>;
  label: string;
  submitLabel: string;
  pendingLabel: string;
  /** Extra hidden fields, for example the worker id. */
  hidden?: Record<string, string>;
  variant?: 'primary' | 'secondary';
};

/**
 * A form with one required reason. The reason is a controlled field submitted through a
 * transition, so it stays in place when the server returns an error (React would otherwise
 * reset the form after the action).
 */
export function ReasonForm({
  action,
  label,
  submitLabel,
  pendingLabel,
  hidden = {},
  variant = 'primary',
}: ReasonFormProps) {
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);
  const [reason, setReason] = useState('');
  const fieldId = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label htmlFor={fieldId} className="text-sm font-medium">
        {label}
      </label>
      <textarea
        id={fieldId}
        name="reason"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        maxLength={REASON_MAX_LENGTH}
        rows={2}
        className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-sky-700"
      />
      {state.error && <Banner tone="error">{state.error}</Banner>}
      <div>
        <Button type="submit" variant={variant} disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}
