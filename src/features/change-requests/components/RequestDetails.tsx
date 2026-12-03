import { formatTasks } from '@/features/bookings';
import {
  QUALIFICATION_HINTS,
  QUALIFICATION_SHORT_LABELS,
  regularCleanerText,
  serviceLabel,
} from '@/features/matching';
import { HintTag } from '@/shared/ui';
import { formatHelsinkiDateTime } from '@/shared/time';
import { describeRequest } from '../rules';
import type { RequestDetail } from '../types';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1 sm:grid-cols-[12rem_1fr]">
      <dt className="text-sm font-medium text-slate-600">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/**
 * What the customer asked and the booking it is about, as the supervisor sees it. The urgency
 * and status badges are shown by the page header.
 */
export function RequestDetails({ detail }: { detail: RequestDetail }) {
  const qualifications = detail.site.requiredQualifications;
  return (
    <div className="flex flex-col gap-4 rounded-md border border-slate-200 bg-white p-4">
      <dl className="flex flex-col gap-2">
        <Row label="Asiakas">{detail.customerName}</Row>
        <Row label="Kohde">
          {detail.site.name}
          {detail.site.siteType ? ` (${detail.site.siteType})` : ''}, {detail.site.address} (alue{' '}
          {detail.site.area})
        </Row>
        <Row label="Palvelu">{serviceLabel(detail.booking.service, detail.booking.schedule)}</Row>
        <Row label="Vaaditut pätevyydet">
          {qualifications.length > 0
            ? qualifications.map((qualification) => (
                <HintTag key={qualification} tone="info" hint={QUALIFICATION_HINTS[qualification]}>
                  {QUALIFICATION_SHORT_LABELS[qualification]}
                </HintTag>
              ))
            : 'Ei erityisvaatimuksia'}
        </Row>
        <Row label="Nykyiset tehtävät">{formatTasks(detail.booking.tasks)}</Row>
        <Row label="Nykyinen siivooja">{detail.currentWorker?.name ?? 'Ei määrätty'}</Row>
        <Row label="Vakiosiivooja">
          {detail.regularCleaner ? regularCleanerText(detail.regularCleaner) : 'Ei vakiosiivoojaa'}
        </Row>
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
