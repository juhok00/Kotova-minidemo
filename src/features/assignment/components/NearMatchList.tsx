import type { NearMatch, UrgencyTier } from '@/features/matching';
import { MetQualifications } from './MetQualifications';
import { OverrideForm } from './OverrideForm';
import { ScoreInfo } from './ScoreInfo';

type NearMatchListProps = {
  requestId: string;
  nearMatches: readonly NearMatch[];
  urgency: UrgencyTier;
  /** False when the request cannot be assigned now: no override forms. */
  canAssign: boolean;
  /** Validated page the supervisor came from; kept through the action's redirect. */
  returnPath: string | null;
};

/**
 * The problems in red, then the met qualifications in green, then the other lines. With
 * `skipBlocking` the problems that cannot be overridden are left out (shown above the list).
 */
function MatchLines({ match, skipBlocking = false }: { match: NearMatch; skipBlocking?: boolean }) {
  const shown = skipBlocking
    ? match.violations.filter((violation) => violation.overridable)
    : match.violations;
  return (
    <ul className="list-disc pl-5 text-sm">
      {shown.map((violation) => (
        <li key={violation.text} className="text-red-800">
          {violation.text}
        </li>
      ))}
      <MetQualifications qualifications={match.metQualifications} />
      {match.explanation
        .filter((line) => !match.violations.some((violation) => violation.text === line))
        .map((line) => (
          <li key={line}>{line}</li>
        ))}
    </ul>
  );
}

/**
 * Cleaners who fail at least one hard constraint, in two groups. Those whose every violation may
 * be overridden can be assigned with a reason, so they come first with their points. Those who
 * cannot be assigned at all are shown without points: a high score there would read like a
 * recommendation. Both groups keep the ranking order (fewest problems first, then points).
 */
export function NearMatchList({
  requestId,
  returnPath,
  nearMatches,
  urgency,
  canAssign,
}: NearMatchListProps) {
  if (nearMatches.length === 0) return <p className="text-sm text-slate-600">Ei lähes sopivia.</p>;
  const overridable = nearMatches.filter((match) => match.canOverride);
  const blocked = nearMatches.filter((match) => !match.canOverride);
  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="overridable-heading" className="flex flex-col gap-2">
        <h3 id="overridable-heading" className="font-semibold">
          Voidaan määrätä poikkeuksena
        </h3>
        {overridable.length === 0 ? (
          <p className="text-sm text-slate-600">Ei ketään.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {overridable.map((match) => (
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
                <MatchLines match={match} />
                {canAssign && (
                  <OverrideForm
                    requestId={requestId}
                    workerId={match.workerId}
                    workerName={match.name}
                    returnPath={returnPath}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {blocked.length > 0 && (
        <section aria-labelledby="blocked-heading" className="flex flex-col gap-2">
          <h3 id="blocked-heading" className="font-semibold">
            Ei voida määrätä
          </h3>
          <ul className="flex flex-col gap-3">
            {blocked.map((match) => {
              const blocking = match.violations.filter((violation) => !violation.overridable);
              return (
                <li
                  key={match.workerId}
                  className="flex flex-col gap-2 rounded-md border border-slate-200 bg-white p-4 text-slate-700"
                >
                  <p className="font-medium">{match.name}</p>
                  <p className="text-sm font-medium text-red-800">
                    Ei valittavissa: {blocking.map((violation) => violation.text).join('; ')}
                  </p>
                  <MatchLines match={match} skipBlocking />
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
