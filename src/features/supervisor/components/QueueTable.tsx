import Link from 'next/link';
import { describeRequest, StatusBadge, UrgencyBadge } from '@/features/change-requests';
import type { DashboardRow } from '../dashboard';

/** Open requests in queue order. The site link opens the request; its name says which. */
export function QueueTable({ rows, now }: { rows: readonly DashboardRow[]; now: Date }) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-slate-200 bg-white p-4 text-slate-600">
        Ei avoimia muutospyyntöjä.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">
              Kiireellisyys
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Kohde
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Asiakas
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Muutos
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Sopivia
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              <span className="sr-only">Avaa</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-slate-200 align-top hover:bg-slate-50">
              <td className="px-4 py-3">
                <div className="flex flex-col items-start gap-1">
                  <UrgencyBadge urgency={row.urgency} affectedStart={row.affectedStart} now={now} />
                  {row.status !== 'new' && <StatusBadge status={row.status} />}
                </div>
              </td>
              <td className="px-4 py-3 font-medium">{row.siteName}</td>
              <td className="px-4 py-3 text-slate-700">{row.customerName}</td>
              <td className="px-4 py-3 text-slate-700">
                {describeRequest(row).map((line) => (
                  <div key={line}>{line}</div>
                ))}
              </td>
              <td
                className={`px-4 py-3 font-semibold ${row.status === 'new' && row.kind !== 'skip' && row.eligibleCount === 0 ? 'text-red-700' : ''}`}
              >
                {row.kind === 'skip' ? '-' : row.eligibleCount}
              </td>
              <td className="px-4 py-3">
                <Link
                  href={`/tyonjohto/pyynnot/${row.id}`}
                  aria-label={`Avaa pyyntö: ${row.siteName}`}
                  data-tour="queue-open"
                  className="font-medium text-sky-800 underline"
                >
                  Avaa
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
