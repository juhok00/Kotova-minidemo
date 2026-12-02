import type { NearMatch } from '@/features/matching';

/**
 * Cleaners who fail at least one hard constraint, with the reasons first. Read-only: the
 * exception actions (override, propose times, reject) come with plan 006.
 */
export function NearMatchList({ nearMatches }: { nearMatches: readonly NearMatch[] }) {
  if (nearMatches.length === 0) return <p className="text-sm text-slate-600">Ei lähes sopivia.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {nearMatches.map((match) => (
        <li key={match.workerId} className="rounded-md border border-slate-200 bg-slate-50 p-4">
          <p className="font-medium">{match.name}</p>
          <ul className="mt-1 list-disc pl-5 text-sm">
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
        </li>
      ))}
    </ul>
  );
}
