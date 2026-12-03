import { formatHelsinkiDate, formatTimeRange } from '@/features/bookings';
import { SubmitButton } from '@/shared/ui';
import { chooseSlot, declineSlots } from '../actions';
import type { CustomerSlotOffer } from '../types';

/** The customer picks one offered time, or says none of them suit. */
export function SlotChoice({
  requestId,
  offers,
}: {
  requestId: string;
  offers: readonly CustomerSlotOffer[];
}) {
  const choose = chooseSlot.bind(null, requestId);
  return (
    <div className="mt-3 flex flex-col gap-2 rounded-md bg-sky-50 p-3">
      <p className="text-sm font-semibold">Valitse uusi aika</p>
      <ul className="flex flex-col gap-2">
        {offers.map((offer) => (
          <li key={offer.start.toISOString()} className="flex flex-wrap items-center gap-3">
            <form action={choose}>
              <input type="hidden" name="start" value={offer.start.toISOString()} />
              <SubmitButton
                label={`${formatHelsinkiDate(offer.start)}, ${formatTimeRange(offer)}`}
                pendingLabel="Vahvistetaan..."
              />
            </form>
            {offer.regularFirstName && (
              <span className="text-sm text-slate-700">
                Vakiosiivoojasi {offer.regularFirstName}
              </span>
            )}
          </li>
        ))}
      </ul>
      <form action={declineSlots.bind(null, requestId)}>
        <SubmitButton
          label="Mikään ajoista ei sovi"
          pendingLabel="Lähetetään..."
          variant="secondary"
        />
      </form>
    </div>
  );
}
