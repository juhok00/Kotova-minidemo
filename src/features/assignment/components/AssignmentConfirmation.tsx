import { formatBookingTime, formatTasks } from '@/features/bookings';
import type { RequestDetail } from '@/features/change-requests';
import { BackLink } from '@/shared/ui';
import { isSameWorker } from '../rules';

type AssignmentConfirmationProps = {
  detail: RequestDetail;
  previousWorkerId: string | null;
  /** Who had the booking before, when known. */
  previousWorkerName: string | null;
  /** Assigned with a supervisor override. */
  override: boolean;
  /** Validated page the supervisor came from, or null for the queue. */
  returnPath: string | null;
};

/** What the assignment just changed, shown right after "Valitse" or an override. */
export function AssignmentConfirmation({
  detail,
  previousWorkerId,
  previousWorkerName,
  override,
  returnPath,
}: AssignmentConfirmationProps) {
  const assigned = detail.currentWorker?.name ?? '';
  const sameWorker = isSameWorker(previousWorkerId, detail.currentWorker?.id ?? null);
  return (
    <section
      role="status"
      aria-labelledby="confirmation-heading"
      className="flex flex-col gap-3 rounded-md border border-green-300 bg-green-50 p-4 text-green-950"
    >
      <h2 id="confirmation-heading" className="text-lg font-semibold">
        Pyyntö hyväksytty ja siivooja määrätty
      </h2>
      <dl className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-[10rem_1fr]">
        <dt className="font-medium">Siivooja</dt>
        <dd>{assigned}</dd>
        <dt className="font-medium">Kohde</dt>
        <dd>
          {detail.site.name}, {detail.customerName}
        </dd>
        <dt className="font-medium">Aika nyt</dt>
        <dd>{formatBookingTime(detail.booking.range)}</dd>
        <dt className="font-medium">Tehtävät</dt>
        <dd>{formatTasks(detail.booking.tasks)}</dd>
      </dl>
      <ul className="list-disc pl-5 text-sm">
        {override && <li>Määrätty poikkeuksena. Perustelu kirjattiin tapahtumalokiin.</li>}
        {sameWorker && <li>Sama siivooja jatkaa, vuoro päivitettiin uuteen aikaan.</li>}
        {!sameWorker && previousWorkerName && (
          <li>Aiemman siivoojan ({previousWorkerName}) vuoro peruttiin.</li>
        )}
        <li>Asiakas näkee pyynnön tilana &quot;Hyväksytty&quot;.</li>
        <li>Määräys kirjattiin tapahtumalokiin.</li>
      </ul>
      <BackLink returnPath={returnPath} />
    </section>
  );
}
