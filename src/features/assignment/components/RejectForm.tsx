'use client';

import { rejectRequest } from '../actions';
import { ReasonForm } from './ReasonForm';

/** Rejects the request; the customer sees the reason. */
export function RejectForm({ requestId }: { requestId: string }) {
  return (
    <ReasonForm
      action={rejectRequest.bind(null, requestId)}
      label="Perustelu (näkyy asiakkaalle)"
      submitLabel="Hylkää pyyntö"
      pendingLabel="Hylätään..."
      variant="secondary"
    />
  );
}
