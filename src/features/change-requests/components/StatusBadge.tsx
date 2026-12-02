import { STATUS_LABELS } from '../rules';
import type { RequestStatus } from '../types';

const STATUS_CLASSES: Readonly<Record<RequestStatus, string>> = {
  new: 'bg-amber-100 text-amber-900',
  awaiting_customer: 'bg-sky-100 text-sky-900',
  approved: 'bg-green-100 text-green-900',
  rejected: 'bg-red-100 text-red-900',
  cancelled: 'bg-slate-200 text-slate-800',
};

export function StatusBadge({ status }: { status: RequestStatus }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-sm font-medium ${STATUS_CLASSES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}
