import { requireRole } from '@/features/auth';
import { BookingDetails, getBookingDetail } from '@/features/bookings';
import { safeReturnPath } from '@/shared/navigation';
import { BackLink } from '@/shared/ui';

export default async function BookingPage({
  params,
  searchParams,
}: PageProps<'/tyonjohto/varaukset/[id]'>) {
  await requireRole('supervisor');
  const { id } = await params;
  const { paluu } = await searchParams;
  const returnPath = safeReturnPath(paluu);
  const backLink = (
    <BackLink returnPath={returnPath} className="text-sm font-medium text-sky-800 underline" />
  );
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
      <BookingDetails booking={booking} returnPath={returnPath} />
    </>
  );
}
