import { getWorkerNames, ReassignRegularForm } from '@/features/assignment';
import { requireRole } from '@/features/auth';
import { BookingDetails, getBookingDetail } from '@/features/bookings';
import { safeReturnPath } from '@/shared/navigation';
import { helsinkiDateInput } from '@/shared/time';
import { BackLink } from '@/shared/ui';

/** Every cleaner except the current regular cleaner, by name. */
async function reassignCandidates(regularWorkerId: string | null) {
  const names = await getWorkerNames();
  return [...names]
    .filter(([id]) => id !== regularWorkerId)
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fi'));
}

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
      {booking.regularVisitId && (
        <section
          aria-labelledby="reassign-heading"
          className="flex flex-col gap-3 rounded-md border border-slate-200 bg-white p-4"
        >
          <h2 id="reassign-heading" className="text-lg font-semibold">
            Vaihda vakiosiivooja
          </h2>
          <p className="text-sm text-slate-600">
            Vakiokäynnin tulevat käynnit siirtyvät uudelle siivoojalle valitusta päivästä alkaen.
            Käynnit, joihin hän ei sovi, jäävät ennalleen.
          </p>
          <ReassignRegularForm
            bookingId={booking.id}
            cleaners={await reassignCandidates(booking.regularCleaner?.workerId ?? null)}
            today={helsinkiDateInput(new Date())}
          />
        </section>
      )}
    </>
  );
}
