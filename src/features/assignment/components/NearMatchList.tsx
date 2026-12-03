import type { NearMatch, UrgencyTier } from '@/features/matching';
import { OverrideForm } from './OverrideForm';
import { ScoreInfo } from './ScoreInfo';

type NearMatchListProps = {
  requestId: string;
  nearMatches: readonly NearMatch[];
  urgency: UrgencyTier;
  /** False when the request cannot be assigned now: no override forms. */
  canAssign: boolean;
};

/**
 * Cleaners who fail at least one hard constraint, with the reasons first. Those whose every
 * violation may be overridden get a form to assign them with a reason.
 */
export function NearMatchList({ requestId, nearMatches, urgency, canAssign }: NearMatchListProps) {
  if (nearMatches.length === 0) return <p className="text-sm text-slate-600">Ei lähes sopivia.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {nearMatches.map((match) => {
        const blocking = match.violations.filter((violation) => !violation.overridable);
        return (
          <li
            key={match.workerId}
            className="flex flex-col gap-2 rounded-md border border-slate-200 bg-slate-50 p-4"
          >
            <p className="font-medium">{match.name}</p>
            <ScoreInfo
              name={match.name}
              score={match.score}
              parts={match.scoreParts}
              urgency={urgency}
            />
            <ul className="list-disc pl-5 text-sm">
              {match.violations.map((violation) => (
                <li key={violation.text} className="text-red-800">
                  {violation.text}
                </li>
              ))}
              {match.explanation
                .filter((line) => !match.violations.some((violation) => violation.text === line))
                .map((line) => (
                  <li key={line}>{line}</li>
                ))}
            </ul>
            {match.canOverride && canAssign && (
              <OverrideForm
                requestId={requestId}
                workerId={match.workerId}
                workerName={match.name}
              />
            )}
            {!match.canOverride && (
              <p className="text-sm text-slate-700">
                Ei voi määrätä poikkeuksena: {blocking.map((violation) => violation.text).join('; ')}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
