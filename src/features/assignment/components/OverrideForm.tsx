'use client';

import { overrideAssign } from '../actions';
import { ReasonForm } from './ReasonForm';

/** Assigns a near-match with a reason that goes only to the event log. */
export function OverrideForm({
  requestId,
  workerId,
  workerName,
}: {
  requestId: string;
  workerId: string;
  workerName: string;
}) {
  return (
    <ReasonForm
      action={overrideAssign.bind(null, requestId)}
      label={`Ohituksen perustelu, ${workerName} (näkyy vain tapahtumalokissa)`}
      submitLabel={`Määrää ohituksella: ${workerName}`}
      pendingLabel="Määrätään..."
      hidden={{ workerId }}
    />
  );
}
