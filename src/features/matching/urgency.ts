import type { UrgencyTier } from './types';

export const SHORT_NOTICE_LIMIT_MS = 24 * 60 * 60 * 1000;

export const URGENCY_LABELS: Readonly<Record<UrgencyTier, string>> = {
  in_progress: 'Käynnissä',
  short_notice: 'Lyhyt varoitusaika',
  advance: 'Ennakkoon',
};

/**
 * Urgency is computed when read, not stored, so a request filed 30 h ahead becomes short notice
 * as time passes. The earlier of the two starts counts: moving a booking earlier is as urgent as
 * the new time. Exactly 24 h is still advance, like the database trigger.
 */
export function computeUrgency(
  originalStart: Date,
  requestedStart: Date | null,
  now: Date,
): UrgencyTier {
  if (now.getTime() >= originalStart.getTime()) return 'in_progress';
  const affected = Math.min(originalStart.getTime(), requestedStart?.getTime() ?? Infinity);
  return affected - now.getTime() < SHORT_NOTICE_LIMIT_MS ? 'short_notice' : 'advance';
}

const TIER_ORDER: Readonly<Record<UrgencyTier, number>> = {
  in_progress: 0,
  short_notice: 1,
  advance: 2,
};

export type QueueItem = { urgency: UrgencyTier; affectedStart: Date };

/** Supervisor queue order: most urgent tier first, then the earliest affected start. */
export function compareQueueItems(a: QueueItem, b: QueueItem): number {
  return (
    TIER_ORDER[a.urgency] - TIER_ORDER[b.urgency] ||
    a.affectedStart.getTime() - b.affectedStart.getTime()
  );
}
