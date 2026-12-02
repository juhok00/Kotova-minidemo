import { formatHelsinkiDateTime } from '@/shared/time';
import { describeRequest, STATUS_LABELS } from '../rules';
import type { CustomerChangeRequest, RequestStatus } from '../types';

const STATUS_CLASSES: Readonly<Record<RequestStatus, string>> = {
  new: 'bg-amber-100 text-amber-900',
  awaiting_customer: 'bg-sky-100 text-sky-900',
  approved: 'bg-green-100 text-green-900',
  rejected: 'bg-red-100 text-red-900',
  cancelled: 'bg-slate-200 text-slate-800',
};

/** The customer's own requests, newest first (the query orders them). */
export function ChangeRequestList({ requests }: { requests: readonly CustomerChangeRequest[] }) {
  if (requests.length === 0) return <p className="text-slate-600">Ei muutospyyntöjä.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {requests.map((request) => (
        <li key={request.id} className="rounded-md border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">{request.siteName}</p>
            <span
              className={`rounded-full px-2 py-0.5 text-sm font-medium ${STATUS_CLASSES[request.status]}`}
            >
              {STATUS_LABELS[request.status]}
            </span>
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
