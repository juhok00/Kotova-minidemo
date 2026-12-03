import Link from 'next/link';
import { withReturnPath } from '@/shared/navigation';
import { formatHelsinkiDateTime } from '@/shared/time';
import { describeEvent } from '../events';
import type { EventWithRequest } from '../queries';

export function AllEventsTable({
  events,
  workerNames,
  returnPath,
}: {
  events: readonly EventWithRequest[];
  workerNames: ReadonlyMap<string, string>;
  /** This page with its filter, so the request page links back to it. */
  returnPath: string;
}) {
  if (events.length === 0) {
    return (
      <p className="rounded-lg border border-slate-200 bg-white p-4 text-slate-600">
        Ei tapahtumia.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">
              Aika
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Tapahtuma
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Pyyntö
            </th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => (
            <tr key={event.id} className="border-t border-slate-200 align-top hover:bg-slate-50">
              <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                {formatHelsinkiDateTime(event.createdAt)}
              </td>
              <td className="px-4 py-3">{describeEvent(event, workerNames)}</td>
              <td className="px-4 py-3">
                {event.requestId ? (
                  <Link
                    href={withReturnPath(`/tyonjohto/pyynnot/${event.requestId}`, returnPath)}
                    className="text-sky-800 underline"
                  >
                    {event.siteName ?? 'Avaa'}
                  </Link>
                ) : (
                  <span className="text-slate-400">-</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
