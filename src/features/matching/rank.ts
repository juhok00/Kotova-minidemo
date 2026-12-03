import { OVERRIDABLE_CODES, evaluateWorker } from './constraints';
import { candidateLines, violationText } from './explain';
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

function compareNearMatches(a: NearMatch, b: NearMatch): number {
  return (
    Number(b.canOverride) - Number(a.canOverride) ||
    a.violations.length - b.violations.length ||
    compareStable(a, b)
  );
}

/**
 * Splits the cleaners into eligible candidates (every hard constraint passes), ranked by score,
 * and near-matches (at least one violation), with a Finnish explanation for each.
 */
export function rankCandidates(
  request: MatchRequest,
  workers: readonly WorkerData[],
): RankingResult {
  const eligible: RankedCandidate[] = [];
  const nearMatches: NearMatch[] = [];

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
    if (evaluation.violations.length === 0) {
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
      explanation: [...violations.map((violation) => violation.text), ...candidate.explanation],
      violations,
      canOverride: violations.every((violation) => violation.overridable),
    });
  }

  return {
    eligible: eligible.sort(compareStable),
    nearMatches: nearMatches.sort(compareNearMatches),
  };
}
