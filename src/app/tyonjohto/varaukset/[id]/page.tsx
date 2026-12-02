import Link from 'next/link';
import { requireRole } from '@/features/auth';
import { BookingDetails, getBookingDetail } from '@/features/bookings';

const backLink = (
  <Link href="/tyonjohto" className="text-sm font-medium text-sky-800 underline">
    Takaisin jonoon
  </Link>
);

export default async function BookingPage({ params }: PageProps<'/tyonjohto/varaukset/[id]'>) {
  await requireRole('supervisor');
  const { id } = await params;
  const booking = await getBookingDetail(id);
  if (!booking) {
    return (
      <>
        {backLink}
        <h1 className="text-2xl font-semibold">Varausta ei löytynyt</h1>
      </>
    );
  }
  return (
    <>
      {backLink}
      <div>
        <h1 className="text-2xl font-semibold">{booking.site.name}</h1>
        <p className="text-sm text-slate-600">Varaus, {booking.customerName}</p>
      </div>
      <BookingDetails booking={booking} />
    </>
  );
}
