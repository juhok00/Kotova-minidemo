'use client';

import { useFormStatus } from 'react-dom';
import { Button } from './Button';

/** A submit button that is disabled while its form's action runs, so one click submits once. */
export function SubmitButton({
  label,
  pendingLabel,
  variant = 'primary',
}: {
  label: string;
  pendingLabel: string;
  variant?: 'primary' | 'secondary';
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} disabled={pending}>
      {pending ? pendingLabel : label}
    </Button>
  );
}
