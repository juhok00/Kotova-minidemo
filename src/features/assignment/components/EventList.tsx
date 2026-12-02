import { formatHelsinkiDateTime } from '@/shared/time';
import { describeEvent, type AuditEvent } from '../events';

/** The request's audit log, oldest first (the query orders it). */
export function EventList({
  events,
  workerNames,
}: {
  events: readonly AuditEvent[];
  workerNames: ReadonlyMap<string, string>;
}) {
  if (events.length === 0) return <p className="text-sm text-slate-600">Ei tapahtumia.</p>;
  return (
    <ol className="flex flex-col gap-1 text-sm">
      {events.map((event) => (
        <li key={event.id} className="flex flex-col gap-0 sm:flex-row sm:gap-3">
          <span className="w-44 shrink-0 text-slate-500">
            {formatHelsinkiDateTime(event.createdAt)}
          </span>
          <span>{describeEvent(event, workerNames)}</span>
        </li>
      ))}
    </ol>
  );
}
