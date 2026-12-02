import Link from 'next/link';
import { formatBookingTime } from '@/features/bookings';
import { formatHelsinkiDateTime } from '@/shared/time';
import { describeRequest } from '../rules';
import type { SupervisorQueueItem } from '../types';
import { StatusBadge } from './StatusBadge';
import { UrgencyBadge } from './UrgencyBadge';

/** Open requests in queue order (the query sorts them). */
export function RequestQueue({ items, now }: { items: readonly SupervisorQueueItem[]; now: Date }) {
  if (items.length === 0) return <p className="text-slate-600">Ei avoimia muutospyyntöjä.</p>;
  return (
    <ol className="flex flex-col gap-3">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex flex-col gap-3 rounded-md border border-slate-200 bg-white p-4 sm:flex-row sm:items-start sm:justify-between"
        >
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <UrgencyBadge urgency={item.urgency} affectedStart={item.affectedStart} now={now} />
              <StatusBadge status={item.status} />
            </div>
            <p className="font-medium">
              {item.siteName}
              <span className="font-normal text-slate-600">, {item.customerName}</span>
            </p>
            <p className="text-sm">Nyt: {formatBookingTime(item.bookingRange)}</p>
            <ul className="text-sm">
              {describeRequest(item).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="text-xs text-slate-500">
              Lähetetty {formatHelsinkiDateTime(item.createdAt)}
            </p>
          </div>
          <Link
            href={`/tyonjohto/pyynnot/${item.id}`}
            className="shrink-0 font-medium text-sky-800 underline"
            aria-label={`Avaa pyyntö: ${item.siteName}`}
          >
            Avaa
          </Link>
        </li>
      ))}
    </ol>
  );
}
