import Link from 'next/link';
import { AppHeader, AUTO_RESET_NOTICE, AUTO_RESET_PARAM, requireRole } from '@/features/auth';
import {
  BookingList,
  getCustomerBookings,
  getCustomerName,
  getCustomerSites,
  SiteList,
  upcomingBookings,
} from '@/features/bookings';
import {
  ChangeRequestList,
  getCustomerRequests,
  isOpenStatus,
  requestBlockReason,
  slotChoiceMessage,
} from '@/features/change-requests';
import { Banner } from '@/shared/ui';

export default async function CustomerPage({ searchParams }: PageProps<'/asiakas'>) {
  const user = await requireRole('customer');
  const params = await searchParams;
  const { luotu, valittu, palautettu, virhe } = params;
  const [customerName, sites, bookings, requests] = await Promise.all([
    getCustomerName(),
    getCustomerSites(),
    getCustomerBookings(),
    getCustomerRequests(),
  ]);

  const now = new Date();
  const openBookingIds = new Set(
    requests.filter((request) => isOpenStatus(request.status)).map((request) => request.bookingId),
  );
  const bookingItems = upcomingBookings(bookings, now).map((booking) => {
    const reason = requestBlockReason(booking, openBookingIds.has(booking.id), now);
    return {
      booking,
      action: reason ? (
        <span className="text-slate-600">{reason}</span>
      ) : (
        <Link
          href={`/asiakas/pyynnot/uusi?varaus=${booking.id}`}
          data-tour="request-change"
          className="font-medium text-sky-800 underline"
        >
          Pyydä muutosta
        </Link>
      ),
    };
  });

  return (
    <>
      <AppHeader title={customerName ?? 'Asiakas'} userLabel={user.email} />
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 py-10">
        <h1 className="text-2xl font-semibold">{customerName ?? 'Asiakas'}</h1>
        {luotu === '1' && <Banner tone="success">Muutospyyntö lähetetty.</Banner>}
        {valittu === '1' && <Banner tone="success">Uusi aika vahvistettu.</Banner>}
        {params[AUTO_RESET_PARAM] === '1' && <Banner tone="info">{AUTO_RESET_NOTICE}</Banner>}
        {palautettu === '1' && (
          <Banner tone="info">Pyyntö palautettu työnjohdolle. Saat uudet ehdotukset.</Banner>
        )}
        {virhe !== undefined && <Banner tone="error">{slotChoiceMessage(virhe)}</Banner>}

        <section aria-labelledby="bookings-heading" className="flex flex-col gap-3">
          <h2 id="bookings-heading" className="text-lg font-semibold">
            Tulevat siivoukset
          </h2>
          <BookingList items={bookingItems} />
        </section>

        <section aria-labelledby="requests-heading" className="flex flex-col gap-3">
          <h2 id="requests-heading" className="text-lg font-semibold">
            Muutospyynnöt
          </h2>
          <ChangeRequestList requests={requests} />
        </section>

        <section data-tour="sites" aria-labelledby="sites-heading" className="flex flex-col gap-3">
          <h2 id="sites-heading" className="text-lg font-semibold">
            Kohteet
          </h2>
          <SiteList sites={sites} />
        </section>
      </main>
    </>
  );
}
