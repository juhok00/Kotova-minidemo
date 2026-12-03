import Link from 'next/link';
import { z } from 'zod';
import { AppHeader, requireRole } from '@/features/auth';
import {
  formatBookingTime,
  formatTasks,
  getCustomerBooking,
  type CustomerBooking,
} from '@/features/bookings';
import { serviceLabel } from '@/features/matching';
import {
  ChangeRequestForm,
  hasOpenRequest,
  requestBlockReason,
  START_TIME_OPTIONS,
} from '@/features/change-requests';
import { formatHelsinkiClock, helsinkiDateInput } from '@/shared/time';
import { Banner } from '@/shared/ui';

const MINUTE_MS = 60_000;

/**
 * The start-time option nearest to the booking's current start (for example 11.15 gives 11.30),
 * kept inside the 07.00 to 21.00 grid, so the default never looks like an unrelated time.
 */
function timeOptionFor(start: Date): string {
  const [hours, minutes] = formatHelsinkiClock(start).split('.').map(Number);
  const first = 7 * 60;
  const index = Math.round((hours * 60 + minutes - first) / 30);
  const clamped = Math.min(Math.max(index, 0), START_TIME_OPTIONS.length - 1);
  return START_TIME_OPTIONS[clamped];
}

function BackLink() {
  return (
    <Link href="/asiakas" className="font-medium text-sky-800 underline">
      Takaisin omiin siivouksiin
    </Link>
  );
}

function PageTitle() {
  return <h1 className="text-2xl font-semibold">Uusi muutospyyntö</h1>;
}

function BookingSummary({ booking }: { booking: CustomerBooking }) {
  return (
    <section className="rounded-md border border-slate-200 bg-white p-4">
      <h2 className="font-medium">{booking.siteName}</h2>
      <p className="text-sm text-slate-700">{serviceLabel(booking.service, booking.schedule)}</p>
      <p className="text-sm">{formatBookingTime(booking.range)}</p>
      <p className="text-sm text-slate-600">{formatTasks(booking.tasks)}</p>
    </section>
  );
}

export default async function NewChangeRequestPage({
  searchParams,
}: PageProps<'/asiakas/pyynnot/uusi'>) {
  const user = await requireRole('customer');
  const { varaus } = await searchParams;
  const bookingId = z.uuid().safeParse(varaus);
  const booking = bookingId.success ? await getCustomerBooking(bookingId.data) : null;
  const now = new Date();
  const blockReason = booking
    ? requestBlockReason(booking, await hasOpenRequest(booking.id), now)
    : null;

  return (
    <>
      <AppHeader title="Muutospyyntö" userLabel={user.email} />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 py-10">
        {!booking ? (
          <>
            <PageTitle />
            <Banner tone="error">Varausta ei löytynyt.</Banner>
            <BackLink />
          </>
        ) : (
          <>
            {blockReason ? (
              <>
                <PageTitle />
                <BookingSummary booking={booking} />
                <Banner tone="info">{blockReason}.</Banner>
                <BackLink />
              </>
            ) : (
              <ChangeRequestForm
                header={
                  <>
                    <PageTitle />
                    <BookingSummary booking={booking} />
                  </>
                }
                bookingId={booking.id}
                defaults={{
                  date: helsinkiDateInput(booking.range.start),
                  time: timeOptionFor(booking.range.start),
                  durationMinutes:
                    (booking.range.end.getTime() - booking.range.start.getTime()) / MINUTE_MS,
                  tasks: booking.tasks,
                  siteKind: booking.siteKind,
                  isRegularVisit: booking.schedule !== null,
                }}
              />
            )}
          </>
        )}
      </main>
    </>
  );
}
