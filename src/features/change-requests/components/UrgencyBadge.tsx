import { URGENCY_LABELS, type UrgencyTier } from '@/features/matching';
import { Countdown } from '@/shared/ui';

const URGENCY_CLASSES: Readonly<Record<UrgencyTier, string>> = {
  in_progress: 'bg-red-700 text-white',
  short_notice: 'bg-orange-100 text-orange-900 border border-orange-400',
  advance: 'bg-slate-100 text-slate-800 border border-slate-300',
};

type UrgencyBadgeProps = {
  urgency: UrgencyTier;
  /** The start the urgency is measured from; shown as a live 'alkaa ... kuluttua'. */
  affectedStart: Date;
  now: Date;
};

export function UrgencyBadge({ urgency, affectedStart, now }: UrgencyBadgeProps) {
  return (
    <span className={`rounded px-2 py-0.5 text-sm font-medium ${URGENCY_CLASSES[urgency]}`}>
      {URGENCY_LABELS[urgency]}, <Countdown target={affectedStart} serverNow={now} />
    </span>
  );
}
