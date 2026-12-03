import { formatHelsinkiDateTime } from '@/shared/time';
import { describeRequest } from '../rules';
import type { CustomerChangeRequest } from '../types';
import { SlotChoice } from './SlotChoice';
import { StatusBadge } from './StatusBadge';

/** The customer's own requests, newest first (the query orders them). */
export function ChangeRequestList({ requests }: { requests: readonly CustomerChangeRequest[] }) {
  if (requests.length === 0) return <p className="text-slate-600">Ei muutospyyntöjä.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {requests.map((request) => (
        <li key={request.id} className="rounded-md border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">{request.siteName}</p>
            <StatusBadge status={request.status} />
          </div>
          {request.bookingStart && (
            <p className="text-sm text-slate-600">
              Varaus: {formatHelsinkiDateTime(request.bookingStart)}
            </p>
          )}
          <ul className="mt-2 text-sm">
            {describeRequest(request).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {request.customerNote && (
            <p className="mt-2 text-sm text-slate-600">Lisätieto: {request.customerNote}</p>
          )}
          {request.status === 'awaiting_customer' && request.offers.length > 0 && (
            <SlotChoice requestId={request.id} offers={request.offers} />
          )}
          {request.status === 'rejected' && request.decisionReason && (
            <p className="mt-2 text-sm text-red-800">Perustelu: {request.decisionReason}</p>
          )}
          <p className="mt-2 text-xs text-slate-500">
            Lähetetty {formatHelsinkiDateTime(request.createdAt)}
          </p>
        </li>
      ))}
    </ul>
  );
}
