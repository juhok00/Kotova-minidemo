import Link from 'next/link';
import {
  QUALIFICATION_HINTS,
  QUALIFICATION_SHORT_LABELS,
  QUALIFICATIONS,
  regularCleanerText,
  serviceLabel,
  type Qualification,
} from '@/features/matching';
import { withReturnPath } from '@/shared/navigation';
import { HintTag } from '@/shared/ui';
import { formatHelsinkiDateTime } from '@/shared/time';
import { formatHelsinkiDate, formatTasks, formatTimeRange } from '../format';
import type { BookingDetail } from '../queries';

const REQUEST_KIND_LABELS: Readonly<Record<string, string>> = {
  move: 'Siirto',
  scope: 'Laajuuden muutos',
  skip: 'Jätä käynti väliin',
};

const REQUEST_STATUS: Readonly<Record<string, string>> = {
  new: 'Käsittelyssä',
  awaiting_customer: 'Odottaa asiakkaan valintaa',
  approved: 'Hyväksytty',
  rejected: 'Hylätty',
  cancelled: 'Peruttu',
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1 py-2 sm:grid-cols-[12rem_1fr]">
      <dt className="text-sm font-medium text-slate-600">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

export function BookingDetails({
  booking,
  returnPath,
}: {
  booking: BookingDetail;
  /** Validated page the supervisor came from; passed on to the request links. */
  returnPath: string | null;
}) {
  const qualifications = booking.site.requiredQualifications.filter((q): q is Qualification =>
    (QUALIFICATIONS as readonly string[]).includes(q),
  );
  return (
    <div className="flex flex-col gap-6">
      <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white px-4">
        <Row label="Aika">
          {formatHelsinkiDate(booking.range.start)}, {formatTimeRange(booking.range)}
        </Row>
        <Row label="Palvelu">{serviceLabel(booking.service, booking.schedule)}</Row>
        <Row label="Vakiosiivooja">
          {booking.regularCleaner
            ? regularCleanerText(booking.regularCleaner)
            : 'Ei vakiosiivoojaa'}
        </Row>
        <Row label="Siivooja">{booking.currentWorker?.name ?? 'Ei siivoojaa'}</Row>
        <Row label="Tehtävät">{formatTasks(booking.tasks)}</Row>
        <Row label="Tila">{booking.status === 'cancelled' ? 'Peruttu' : 'Voimassa'}</Row>
        <Row label="Kohde">
          {booking.site.name}
          {booking.site.siteType ? ` (${booking.site.siteType})` : ''}, {booking.site.address} (alue{' '}
          {booking.site.area})
        </Row>
        <Row label="Vaaditut pätevyydet">
          {qualifications.length > 0
            ? qualifications.map((q) => (
                <HintTag key={q} tone="info" hint={QUALIFICATION_HINTS[q]}>
                  {QUALIFICATION_SHORT_LABELS[q]}
                </HintTag>
              ))
            : 'Ei erityisvaatimuksia'}
        </Row>
        <Row label="Asiakas">{booking.customerName}</Row>
      </dl>
      <section aria-labelledby="booking-requests" className="flex flex-col gap-2">
        <h2 id="booking-requests" className="text-lg font-semibold">
          Muutospyynnöt
        </h2>
        {booking.requests.length === 0 ? (
          <p className="text-sm text-slate-600">Ei muutospyyntöjä tälle varaukselle.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {booking.requests.map((request) => (
              <li
                key={request.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm"
              >
                <span>
                  {REQUEST_KIND_LABELS[request.kind] ?? request.kind},{' '}
                  {REQUEST_STATUS[request.status] ?? request.status}
                  <span className="text-slate-500">
                    {' '}
                    · lähetetty {formatHelsinkiDateTime(request.createdAt)}
                  </span>
                </span>
                <Link
                  href={withReturnPath(`/tyonjohto/pyynnot/${request.id}`, returnPath)}
                  className="font-medium text-sky-800 underline"
                >
                  Avaa pyyntö
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
