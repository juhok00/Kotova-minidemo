import Link from 'next/link';
import { formatTimeRange } from '@/features/bookings';
import { formatHours, QUALIFICATION_SHORT_LABELS, SKILL_LABELS } from '@/features/matching';
import { withReturnPath } from '@/shared/navigation';
import { HintTag } from '@/shared/ui';
import type { CleanerOverview } from '../overview';

function HoursBar({ cleaner }: { cleaner: CleanerOverview }) {
  const hours = formatHours(cleaner.weekMinutes);
  if (cleaner.zeroHour) {
    return <span className="text-sm text-slate-700">{hours} h tällä viikolla</span>;
  }
  const percent = Math.min(
    100,
    Math.round((cleaner.weekMinutes / cleaner.contractMinutesPerWeek) * 100),
  );
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded bg-slate-200" aria-hidden="true">
        <div
          className={`h-full ${cleaner.overContract ? 'bg-orange-500' : 'bg-sky-500'}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <span
        className={`text-sm whitespace-nowrap ${cleaner.overContract ? 'font-semibold text-orange-700' : 'text-slate-700'}`}
      >
        {hours}/{formatHours(cleaner.contractMinutesPerWeek)} h
        {cleaner.overContract && <span className="sr-only"> (yli sopimustuntien)</span>}
      </span>
    </div>
  );
}

export function CleanerTable({
  cleaners,
  regularVisitCounts,
}: {
  cleaners: readonly CleanerOverview[];
  /** Regular visits (vakiokäynnit) per worker id; a missing id means none. */
  regularVisitCounts: ReadonlyMap<string, number>;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">
              Nimi
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Taidot
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Pätevyydet
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Sopimus
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Vakiokäynnit
            </th>
            <th scope="col" className="w-52 px-4 py-3 font-medium">
              Tunnit tällä viikolla
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Tänään
            </th>
          </tr>
        </thead>
        <tbody>
          {cleaners.map((cleaner) => (
            <tr key={cleaner.id} className="border-t border-slate-200 align-top hover:bg-slate-50">
              <td className="px-4 py-3 font-medium whitespace-nowrap">{cleaner.name}</td>
              <td className="px-4 py-3">
                {cleaner.skills.map((skill) => (
                  <HintTag key={skill}>{SKILL_LABELS[skill]}</HintTag>
                ))}
              </td>
              <td className="px-4 py-3">
                {cleaner.qualifications.length === 0 ? (
                  <span className="text-slate-500">ei</span>
                ) : (
                  cleaner.qualifications.map((qualification) => (
                    // No hover hint here: the hints describe a site's requirement, not the cleaner.
                    <HintTag key={qualification} tone="info">
                      {QUALIFICATION_SHORT_LABELS[qualification]}
                    </HintTag>
                  ))
                )}
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                {cleaner.zeroHour ? (
                  <span className="rounded bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-900">
                    Nollatuntisopimus
                  </span>
                ) : (
                  `${formatHours(cleaner.contractMinutesPerWeek)} h/vko`
                )}
              </td>
              <td className="px-4 py-3">
                {regularVisitCounts.get(cleaner.id) ?? <span className="text-slate-500">ei</span>}
              </td>
              <td className="px-4 py-3">
                <HoursBar cleaner={cleaner} />
              </td>
              <td className="px-4 py-3">
                {cleaner.today.length === 0 ? (
                  <span className="text-slate-500">Vapaa</span>
                ) : (
                  <ul>
                    {cleaner.today.map((shift) => (
                      <li key={shift.bookingId}>
                        <Link
                          href={withReturnPath(
                            `/tyonjohto/varaukset/${shift.bookingId}`,
                            '/tyonjohto/siivoojat',
                          )}
                          className="text-sky-800 underline"
                        >
                          {formatTimeRange(shift.range)}
                        </Link>{' '}
                        <span className="text-slate-600">{shift.siteName}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
