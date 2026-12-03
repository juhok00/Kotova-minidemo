import {
  SCORE_PART_LABELS,
  URGENCY_LABELS,
  type ScorePart,
  type ScorePartKey,
  type UrgencyTier,
} from '@/features/matching';

const COLORS: Readonly<Record<ScorePartKey, string>> = {
  fairness: 'bg-sky-500',
  familiarity: 'bg-emerald-500',
  continuity: 'bg-violet-500',
  reserve: 'bg-amber-500',
};

function label(part: ScorePart): string {
  const text = SCORE_PART_LABELS[part.key];
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "+30/30" or "0/40". */
function pointsText(part: ScorePart): string {
  return part.points > 0 ? `+${part.points}/${part.max}` : `0/${part.max}`;
}

/** The hover card of one part: what it is, why it got these points and how much it can give. */
function Details({ part, urgency }: { part: ScorePart; urgency: UrgencyTier }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-full left-0 z-40 mb-2 hidden w-64 rounded-md bg-slate-900 p-2 text-xs font-normal text-white shadow-lg group-hover:block group-focus-visible:block"
    >
      <span className="block font-semibold">
        {label(part)} {pointsText(part)}
      </span>
      <span className="block">{part.text}</span>
      <span className="mt-1 block text-slate-300">
        Painotus ({URGENCY_LABELS[urgency]}): enintään {part.max} pistettä
      </span>
    </span>
  );
}

/**
 * The points as one bar out of 100: a coloured segment per part, sized by its points, and a
 * legend with every part. Hovering a segment, or hovering or focusing a legend item, shows the
 * part's details. The legend items carry the same details as text for screen readers, so the
 * bar itself is hidden from them.
 */
export function ScoreBar({
  score,
  parts,
  urgency,
}: {
  score: number;
  parts: readonly ScorePart[];
  urgency: UrgencyTier;
}) {
  return (
    <div className="flex w-full max-w-md flex-col gap-1.5 text-sm">
      <p className="text-slate-600">Pisteet {score}/100</p>
      <div className="flex h-3 w-full rounded-full bg-slate-200" aria-hidden="true">
        {parts
          .filter((part) => part.points > 0)
          .map((part) => (
            <span
              key={part.key}
              className={`group relative h-full first:rounded-l-full last:rounded-r-full ${COLORS[part.key]}`}
              style={{ width: `${part.points}%` }}
            >
              <Details part={part} urgency={urgency} />
            </span>
          ))}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
        {parts.map((part) => (
          <li
            key={part.key}
            tabIndex={0}
            className="group relative flex cursor-default items-center gap-1.5 rounded focus-visible:outline-2 focus-visible:outline-sky-700"
          >
            <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${COLORS[part.key]}`} />
            <span>
              {label(part)} {part.points}/{part.max}
            </span>
            <span className="sr-only">
              : {part.text}. Painotus ({URGENCY_LABELS[urgency]}): enintään {part.max} pistettä.
            </span>
            <Details part={part} urgency={urgency} />
          </li>
        ))}
      </ul>
    </div>
  );
}
