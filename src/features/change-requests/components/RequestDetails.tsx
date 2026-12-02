import { formatBookingTime, formatTasks } from '@/features/bookings';
import { QUALIFICATION_LABELS, type UrgencyTier } from '@/features/matching';
import { formatHelsinkiDateTime } from '@/shared/time';
import { affectedStartOf } from '../queue';
import { describeRequest } from '../rules';
import type { RequestDetail } from '../types';
import { StatusBadge } from './StatusBadge';
import { UrgencyBadge } from './UrgencyBadge';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1 sm:grid-cols-[12rem_1fr]">
      <dt className="text-sm font-medium text-slate-600">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** What the customer asked and the booking it is about, as the supervisor sees it. */
export function RequestDetails({
  detail,
  urgency,
  now,
}: {
  detail: RequestDetail;
  urgency: UrgencyTier;
  now: Date;
}) {
  const qualifications = detail.site.requiredQualifications;
  return (
    <div className="flex flex-col gap-4 rounded-md border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <UrgencyBadge
          urgency={urgency}
          affectedStart={affectedStartOf(detail.booking.range.start, detail.requestedStart)}
          now={now}
        />
        <StatusBadge status={detail.status} />
      </div>
      <dl className="flex flex-col gap-2">
        <Row label="Asiakas">{detail.customerName}</Row>
        <Row label="Kohde">
          {detail.site.name}, {detail.site.address} (alue {detail.site.area})
        </Row>
        <Row label="Vaaditut pätevyydet">
          {qualifications.length > 0
            ? qualifications.map((qualification) => QUALIFICATION_LABELS[qualification]).join(', ')
            : 'Ei erityisvaatimuksia'}
        </Row>
        <Row label="Nykyinen aika">{formatBookingTime(detail.booking.range)}</Row>
        <Row label="Nykyiset tehtävät">{formatTasks(detail.booking.tasks)}</Row>
        <Row label="Nykyinen siivooja">{detail.currentWorker?.name ?? 'Ei määrätty'}</Row>
        <Row label="Pyydetty muutos">
          <ul>
            {describeRequest(detail).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Row>
        {detail.customerNote && <Row label="Asiakkaan lisätieto">{detail.customerNote}</Row>}
        {detail.status === 'rejected' && detail.decisionReason && (
          <Row label="Hylkäyksen perustelu">{detail.decisionReason}</Row>
        )}
        <Row label="Lähetetty">{formatHelsinkiDateTime(detail.createdAt)}</Row>
      </dl>
    </div>
  );
}
