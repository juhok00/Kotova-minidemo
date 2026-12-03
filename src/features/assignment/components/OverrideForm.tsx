'use client';

import { RETURN_PARAM } from '@/shared/navigation';
import { overrideAssign } from '../actions';
import { ReasonForm } from './ReasonForm';

/** Assigns a near-match with a reason that goes only to the event log. */
export function OverrideForm({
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
  return (
    <ReasonForm
      action={overrideAssign.bind(null, requestId)}
      label={`Poikkeuksen perustelu, ${workerName} (näkyy vain tapahtumalokissa)`}
      submitLabel={`Määrää poikkeuksena: ${workerName}`}
      pendingLabel="Määrätään..."
      hidden={returnPath ? { workerId, [RETURN_PARAM]: returnPath } : { workerId }}
    />
  );
}
