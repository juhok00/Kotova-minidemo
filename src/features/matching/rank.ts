import { OVERRIDABLE_CODES, evaluateWorker } from './constraints';
import { candidateLines, violationText } from './explain';
import { regularCleanerLine } from './regular';
import { scoreParts } from './scoring';
import type {
  MatchRequest,
  NearMatch,
  RankedCandidate,
  RankingResult,
  Violation,
  WorkerData,
} from './types';

const byName = new Intl.Collator('fi');

function compareStable(a: RankedCandidate, b: RankedCandidate): number {
  return b.score - a.score || byName.compare(a.name, b.name) || (a.workerId < b.workerId ? -1 : 1);
}

/** Overridable first (the two groups the page shows), then the regular cleaner, then fewest problems. */
function compareNearMatches(regularId: string | null) {
  const rest = regularFirst<NearMatch>(
    regularId,
    (a, b) => a.violations.length - b.violations.length || compareStable(a, b),
  );
  return (a: NearMatch, b: NearMatch): number =>
    Number(b.canOverride) - Number(a.canOverride) || rest(a, b);
}

/** Puts the regular cleaner first and keeps everyone else in `compare` order. */
function regularFirst<T extends RankedCandidate>(
  regularId: string | null,
  compare: (a: T, b: T) => number,
): (a: T, b: T) => number {
  return (a, b) =>
    Number(b.workerId === regularId) - Number(a.workerId === regularId) || compare(a, b);
}

/**
 * Splits the cleaners into eligible candidates (every hard constraint passes), ranked by score,
 * and near-matches (at least one violation), with a Finnish explanation for each. The site's
 * regular cleaner is first among the eligible, or first in their near-match group (overridable
 * or not), whatever their score: an ordering rule explained in their first line, not points.
 */
export function rankCandidates(
  request: MatchRequest,
  workers: readonly WorkerData[],
): RankingResult {
  const eligible: RankedCandidate[] = [];
  const nearMatches: NearMatch[] = [];
  const regular = request.regularCleaner ?? null;

  for (const worker of workers) {
    const evaluation = evaluateWorker(request, worker);
    const parts = scoreParts(evaluation, request.urgency);
    const candidate: RankedCandidate = {
      workerId: worker.id,
      name: worker.name,
      score: parts.reduce((sum, part) => sum + part.points, 0),
      scoreParts: parts,
      explanation: candidateLines(evaluation),
      weekMinutes: evaluation.weekMinutesTotal,
      inReserve: evaluation.inReserve,
      metQualifications: request.site.requiredQualifications.filter((qualification) =>
        worker.qualifications.includes(qualification),
      ),
    };
    const isRegular = regular?.workerId === worker.id;
    if (evaluation.violations.length === 0) {
      if (isRegular) {
        candidate.explanation.unshift(regularCleanerLine(regular.recurrence, true));
      }
      eligible.push(candidate);
      continue;
    }
    const violations: Violation[] = evaluation.violations.map((detail) => ({
      code: detail.code,
      overridable: OVERRIDABLE_CODES.has(detail.code),
      text: violationText(detail),
    }));
    nearMatches.push({
      ...candidate,
      explanation: [
        ...violations.map((violation) => violation.text),
        ...(isRegular ? [regularCleanerLine(regular.recurrence, false)] : []),
        ...candidate.explanation,
      ],
      violations,
      canOverride: violations.every((violation) => violation.overridable),
    });
  }

  return {
    eligible: eligible.sort(regularFirst(regular?.workerId ?? null, compareStable)),
    nearMatches: nearMatches.sort(compareNearMatches(regular?.workerId ?? null)),
  };
}
