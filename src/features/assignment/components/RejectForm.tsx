'use client';

import { RETURN_PARAM } from '@/shared/navigation';
import { rejectRequest } from '../actions';
import { ReasonForm } from './ReasonForm';

/** Rejects the request; the customer sees the reason. */
export function RejectForm({
  requestId,
  returnPath,
}: {
  requestId: string;
  returnPath: string | null;
}) {
  return (
    <ReasonForm
      action={rejectRequest.bind(null, requestId)}
      label="Perustelu (näkyy asiakkaalle)"
      submitLabel="Hylkää pyyntö"
      pendingLabel="Hylätään..."
      variant="secondary"
      hidden={returnPath ? { [RETURN_PARAM]: returnPath } : {}}
    />
  );
}
