import { RETURN_PARAM } from '@/shared/navigation';
import { proposeSlots } from '../actions';
import { MAX_PROPOSED_SLOTS, slotValue, type ProposalOptions, type SlotOption } from '../proposals';
import { slotText } from './slotText';
import { SubmitButton } from '@/shared/ui';

function SlotCheckboxes({ slots, showWorker }: { slots: SlotOption[]; showWorker: boolean }) {
  return (
    <ul className="flex flex-col gap-1">
      {slots.map((slot) => (
        <li key={slotValue(slot)}>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="slot" value={slotValue(slot)} className="size-4" />
            <span>
              {slotText(slot)}
              {showWorker && <span className="text-slate-600"> · {slot.workerName}</span>}
              {slot.sameArea && (
                <span className="ml-2 rounded bg-green-50 px-1.5 py-0.5 text-xs font-medium text-green-800">
                  Samalla alueella
                </span>
              )}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

/**
 * The supervisor ticks 1 to 3 times to offer the customer: the regular cleaner's nearest free
 * times first, then other free times with the cleaner each was computed for.
 */
export function ProposeSlotsForm({
  requestId,
  options,
  regularCleanerName,
  returnPath,
}: {
  requestId: string;
  options: ProposalOptions;
  regularCleanerName: string | null;
  returnPath: string | null;
}) {
  const hasAny = options.regular.length + options.others.length > 0;
  return (
    <form action={proposeSlots.bind(null, requestId)} className="flex flex-col gap-4">
      {returnPath && <input type="hidden" name={RETURN_PARAM} value={returnPath} />}
      {regularCleanerName && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold">
            Vakiosiivoojan {regularCleanerName} vapaat ajat
          </legend>
          {options.regular.length > 0 ? (
            <SlotCheckboxes slots={options.regular} showWorker={false} />
          ) : (
            <p className="text-sm text-slate-600">Ei vapaita aikoja lähipäivinä.</p>
          )}
        </fieldset>
      )}
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold">Muut vapaat ajat</legend>
        {options.others.length > 0 ? (
          <SlotCheckboxes slots={options.others} showWorker />
        ) : (
          <p className="text-sm text-slate-600">Ei muita vapaita aikoja lähipäivinä.</p>
        )}
      </fieldset>
      {hasAny && (
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton label="Ehdota asiakkaalle" pendingLabel="Lähetetään..." />
          <span className="text-sm text-slate-600">Valitse 1 - {MAX_PROPOSED_SLOTS} aikaa.</span>
        </div>
      )}
    </form>
  );
}
