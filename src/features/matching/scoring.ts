import type { WorkerEvaluation } from './constraints';
import type { UrgencyTier } from './types';

export type ScoreWeights = {
  fairness: number;
  familiarity: number;
  continuity: number;
  reserve: number;
};

/**
 * Booked well ahead, spread the work fairly and prefer people who know the site. At short notice
 * (or once started), prefer whoever surely can take it: the cleaner already on the job or a
 * reserve volunteer. Each tier sums to 100.
 */
export const SCORE_WEIGHTS: Readonly<Record<UrgencyTier, ScoreWeights>> = {
  advance: { fairness: 40, familiarity: 30, continuity: 20, reserve: 10 },
  short_notice: { fairness: 10, familiarity: 20, continuity: 40, reserve: 30 },
  in_progress: { fairness: 10, familiarity: 20, continuity: 40, reserve: 30 },
};

/**
 * Share of contract hours still free this week, 0 to 1. Reserve volunteers get the reserve bonus
 * instead and are never scored on fairness, so working a lot never pushes them down.
 */
function fairnessShare(evaluation: WorkerEvaluation): number {
  const contract = evaluation.worker.contractMinutesPerWeek;
  if (evaluation.inReserve || contract <= 0) return 0;
  return Math.max(0, 1 - evaluation.weekMinutesBefore / contract);
}

/** A 0 to 100 integer score. */
export function scoreEvaluation(evaluation: WorkerEvaluation, urgency: UrgencyTier): number {
  const weights = SCORE_WEIGHTS[urgency];
  const score =
    weights.fairness * fairnessShare(evaluation) +
    (evaluation.pastVisits > 0 ? weights.familiarity : 0) +
    (evaluation.isCurrent ? weights.continuity : 0) +
    (evaluation.inReserve ? weights.reserve : 0);
  return Math.round(score);
}
