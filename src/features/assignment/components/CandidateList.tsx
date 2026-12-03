import { formatHours, type RankedCandidate, type UrgencyTier } from '@/features/matching';
import { AssignButton } from './AssignButton';
import { MetQualifications } from './MetQualifications';
import { ScoreInfo } from './ScoreInfo';

type CandidateListProps = {
  requestId: string;
  candidates: readonly RankedCandidate[];
  urgency: UrgencyTier;
  /** False when the request cannot be assigned now: the list is shown without buttons. */
  canAssign: boolean;
  /** Validated page the supervisor came from; kept through the action's redirect. */
  returnPath: string | null;
};

/** Cleaners who pass every hard constraint, best first, each with a Finnish explanation. */
export function CandidateList({
  requestId,
  returnPath,
  candidates,
  urgency,
  canAssign,
}: CandidateListProps) {
  if (candidates.length === 0) {
    return (
      <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        Kukaan siivooja ei täytä kaikkia ehtoja.
      </p>
    );
  }
  return (
    <ol className="flex flex-col gap-3">
      {candidates.map((candidate, index) => (
        <li
          key={candidate.workerId}
          className="flex flex-col gap-3 rounded-md border border-slate-200 bg-white p-4 sm:flex-row sm:items-start sm:justify-between"
        >
          <div className="flex flex-col gap-1">
            <p className="font-medium">
              {index + 1}. {candidate.name}
            </p>
            <ScoreInfo
              name={candidate.name}
              score={candidate.score}
              parts={candidate.scoreParts}
              urgency={urgency}
            />
            <p className="text-sm text-slate-600">
              Viikon tunnit uuden vuoron kanssa {formatHours(candidate.weekMinutes)} h
            </p>
            <ul className="list-disc pl-5 text-sm">
              <MetQualifications qualifications={candidate.metQualifications} />
              {candidate.explanation.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          {canAssign && (
            <AssignButton
              requestId={requestId}
              workerId={candidate.workerId}
              workerName={candidate.name}
              returnPath={returnPath}
            />
          )}
        </li>
      ))}
    </ol>
  );
}
