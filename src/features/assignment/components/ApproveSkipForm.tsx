import { RETURN_PARAM } from '@/shared/navigation';
import { approveSkip } from '../actions';
import { SubmitButton } from '@/shared/ui';

/** Approves skipping this regular visit: the booking and its shift are cancelled. */
export function ApproveSkipForm({
  requestId,
  returnPath,
}: {
  requestId: string;
  returnPath: string | null;
}) {
  return (
    <form action={approveSkip.bind(null, requestId)}>
      {returnPath && <input type="hidden" name={RETURN_PARAM} value={returnPath} />}
      <SubmitButton label="Hyväksy väliin jättäminen" pendingLabel="Hyväksytään..." />
    </form>
  );
}
