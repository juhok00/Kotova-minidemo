import Link from 'next/link';
import { z } from 'zod';
import { AppHeader, requireRole } from '@/features/auth';
import { formatBookingTime, formatTasks, getCustomerBooking } from '@/features/bookings';
import {
  ChangeRequestForm,
  hasOpenRequest,
  requestBlockReason,
  START_TIME_OPTIONS,
} from '@/features/change-requests';
import { formatHelsinkiClock, helsinkiDateInput } from '@/shared/time';
import { Banner } from '@/shared/ui';

const MINUTE_MS = 60_000;

/** 'H.mm' from the Finnish formatter as the 'HH:mm' value the time select uses. */
function timeOptionFor(start: Date): string {
  const [hours, minutes] = formatHelsinkiClock(start).split('.');
  const value = `${hours.padStart(2, '0')}:${minutes}`;
  return START_TIME_OPTIONS.includes(value) ? value : START_TIME_OPTIONS[0];
}

function BackLink() {
  return (
    <Link href="/asiakas" className="font-medium text-sky-800 underline">
      Takaisin omiin siivouksiin
    </Link>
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
        <h1 className="text-2xl font-semibold">Uusi muutospyyntö</h1>
        {!booking ? (
          <>
            <Banner tone="error">Varausta ei löytynyt.</Banner>
            <BackLink />
          </>
        ) : (
          <>
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <h2 className="font-medium">{booking.siteName}</h2>
              <p className="text-sm">{formatBookingTime(booking.range)}</p>
              <p className="text-sm text-slate-600">{formatTasks(booking.tasks)}</p>
            </section>
            {blockReason ? (
              <>
                <Banner tone="info">{blockReason}.</Banner>
                <BackLink />
              </>
            ) : (
              <ChangeRequestForm
                bookingId={booking.id}
                defaults={{
                  date: helsinkiDateInput(booking.range.start),
                  time: timeOptionFor(booking.range.start),
                  durationMinutes:
                    (booking.range.end.getTime() - booking.range.start.getTime()) / MINUTE_MS,
                  tasks: booking.tasks,
                }}
              />
            )}
          </>
        )}
      </main>
    </>
  );
}
