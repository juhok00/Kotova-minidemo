import type { SlotOffer } from '../queries';
import { slotText } from './slotText';

/** The times waiting for the customer's choice, with the cleaner each was offered for. */
export function OfferedSlots({ offers }: { offers: readonly SlotOffer[] }) {
  if (offers.length === 0) return <p className="text-sm text-slate-600">Ei ehdotettuja aikoja.</p>;
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {offers.map((offer) => (
        <li key={offer.start.toISOString()}>
          {slotText(offer)} · {offer.workerName}
          {offer.isRegular && <span className="text-slate-600"> (vakiosiivooja)</span>}
        </li>
      ))}
    </ul>
  );
}
