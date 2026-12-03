import type { WorkerEvaluation } from './constraints';
import { formatHours } from './explain';
import type { ScorePart, ScorePartKey, UrgencyTier } from './types';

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

/**
 * Short Finnish names of the parts. Fairness is shown as "vapaata työaikaa": what it measures
 * (contract hours still free this week), which is how the work gets spread fairly.
 */
export const SCORE_PART_LABELS: Readonly<Record<ScorePartKey, string>> = {
  fairness: 'vapaata työaikaa',
  familiarity: 'kohde tuttu',
  continuity: 'nykyinen siivooja',
  reserve: 'varalla',
};

function fairnessText(evaluation: WorkerEvaluation): string {
  if (evaluation.inReserve) return 'Pisteitä ei lasketa varalla oleville (suostumus lisätyöhön)';
  const contract = evaluation.worker.contractMinutesPerWeek;
  if (contract <= 0) return 'Nollatuntisopimus: ei sopimustunteja, joista olisi vapaana';
  const percent = Math.round(fairnessShare(evaluation) * 100);
  return (
    `Tällä viikolla ${formatHours(evaluation.weekMinutesBefore)}/${formatHours(contract)} h ` +
    `käytetty ennen tätä vuoroa, ${percent} % vapaana`
  );
}

/** Earlier visits that give full familiarity points; fewer give a share (1 visit a quarter). */
export const FULL_FAMILIARITY_VISITS = 4;

/** Share of the familiarity weight, 0 to 1: one visit counts, but several count more. */
function familiarityShare(pastVisits: number): number {
  return Math.min(pastVisits, FULL_FAMILIARITY_VISITS) / FULL_FAMILIARITY_VISITS;
}

function familiarityText(pastVisits: number): string {
  if (pastVisits === 0) return 'Kohde ei tuttu';
  const count =
    pastVisits === 1
      ? 'Kohde tuttu (1 aiempi käynti)'
      : `Kohde tuttu (${pastVisits} aiempaa käyntiä)`;
  return pastVisits < FULL_FAMILIARITY_VISITS
    ? `${count}, täydet pisteet ${FULL_FAMILIARITY_VISITS} käynnistä`
    : count;
}

/**
 * How the score is made up, always in the order fairness, familiarity, continuity, reserve.
 * Points are integers: fairness and familiarity are rounded each on their own, and the score is
 * the sum of the rounded parts.
 */
export function scoreParts(evaluation: WorkerEvaluation, urgency: UrgencyTier): ScorePart[] {
  const weights = SCORE_WEIGHTS[urgency];
  return [
    {
      key: 'fairness',
      points: Math.round(weights.fairness * fairnessShare(evaluation)),
      max: weights.fairness,
      text: fairnessText(evaluation),
    },
    {
      key: 'familiarity',
      points: Math.round(weights.familiarity * familiarityShare(evaluation.pastVisits)),
      max: weights.familiarity,
      text: familiarityText(evaluation.pastVisits),
    },
    {
      key: 'continuity',
      points: evaluation.isCurrent ? weights.continuity : 0,
      max: weights.continuity,
      text: evaluation.isCurrent ? 'Nykyinen siivooja' : 'Ei nykyinen siivooja',
    },
    {
      key: 'reserve',
      points: evaluation.inReserve ? weights.reserve : 0,
      max: weights.reserve,
      text: evaluation.inReserve ? 'Varalla tähän aikaan' : 'Ei varalla',
    },
  ];
}

/** A 0 to 100 integer score: the sum of the parts. */
export function scoreEvaluation(evaluation: WorkerEvaluation, urgency: UrgencyTier): number {
  return scoreParts(evaluation, urgency).reduce((sum, part) => sum + part.points, 0);
}
