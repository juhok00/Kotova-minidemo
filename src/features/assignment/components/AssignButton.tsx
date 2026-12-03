'use client';

import { useFormStatus } from 'react-dom';
import { RETURN_PARAM } from '@/shared/navigation';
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
  returnPath,
}: {
  requestId: string;
  workerId: string;
  workerName: string;
  returnPath: string | null;
}) {
  const action = assignWorker.bind(null, requestId);
  return (
    <form action={action}>
      <input type="hidden" name="workerId" value={workerId} />
      {returnPath && <input type="hidden" name={RETURN_PARAM} value={returnPath} />}
      <SubmitButton workerName={workerName} />
    </form>
  );
}
