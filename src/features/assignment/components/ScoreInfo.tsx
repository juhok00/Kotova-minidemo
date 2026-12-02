'use client';

import { useId, useState } from 'react';
import {
  SCORE_PART_LABELS,
  SCORE_WEIGHTS,
  URGENCY_LABELS,
  type ScorePart,
  type UrgencyTier,
} from '@/features/matching';

/** "+30/30" or "0/40". */
function pointsText(part: ScorePart): string {
  return part.points > 0 ? `+${part.points}/${part.max}` : `0/${part.max}`;
}

function weightsLine(urgency: UrgencyTier): string {
  const weights = SCORE_WEIGHTS[urgency];
  const parts = (Object.keys(SCORE_PART_LABELS) as (keyof typeof SCORE_PART_LABELS)[]).map(
    (key) => `${SCORE_PART_LABELS[key]} ${weights[key]}`,
  );
  return `Painotus (${URGENCY_LABELS[urgency]}): ${parts.join(', ')}`;
}

/**
 * "Pisteet 50/100" with an "i" button that opens how the points were given. A button with
 * aria-expanded (not a hover tooltip), so it works with a keyboard and on touch screens.
 */
export function ScoreInfo({
  name,
  score,
  parts,
  urgency,
}: {
  name: string;
  score: number;
  parts: readonly ScorePart[];
  urgency: UrgencyTier;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="text-sm">
      <p className="flex items-center gap-2 text-slate-600">
        <span>Pisteet {score}/100</span>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`Näytä pisteiden peruste: ${name}`}
          className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-sky-700 text-xs font-semibold text-sky-800 hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
        >
          i
        </button>
      </p>
      <div
        id={panelId}
        hidden={!open}
        className="mt-2 rounded-md border border-sky-200 bg-sky-50 p-3"
      >
        <ul className="flex flex-col gap-1">
          {parts.map((part) => (
            <li key={part.key} className="flex gap-3">
              <span className="w-14 shrink-0 font-medium tabular-nums">{pointsText(part)}</span>
              <span>{part.text}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-600">{weightsLine(urgency)}</p>
      </div>
    </div>
  );
}
