'use client';

import { useFormStatus } from 'react-dom';
import { Button } from '@/shared/ui';
import { assignWorker } from '../actions';

function SubmitButton({ workerName }: { workerName: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} aria-label={`Valitse ${workerName}`}>
      {pending ? 'Määrätään...' : 'Valitse'}
    </Button>
  );
}

/** Assigns this cleaner. Disabled while the action runs, so one click cannot submit twice. */
export function AssignButton({
  requestId,
  workerId,
  workerName,
}: {
  requestId: string;
  workerId: string;
  workerName: string;
}) {
  const action = assignWorker.bind(null, requestId);
  return (
    <form action={action}>
      <input type="hidden" name="workerId" value={workerId} />
      <SubmitButton workerName={workerName} />
    </form>
  );
}
