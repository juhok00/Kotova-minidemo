import Link from 'next/link';
import {
  AssignmentConfirmation,
  assignBlockReason,
  assignErrorMessage,
  buildMatchRequest,
  CandidateList,
  getMatchingWorkers,
  getWorkerName,
  NearMatchList,
} from '@/features/assignment';
import { AppHeader, requireRole } from '@/features/auth';
import { DayTimeline, formatBookingTime, getDayTimeline } from '@/features/bookings';
import { getRequestDetail, isOpenStatus, RequestDetails } from '@/features/change-requests';
import { rankCandidates } from '@/features/matching';
import { Banner } from '@/shared/ui';

const backLink = (
  <Link href="/tyonjohto" className="font-medium text-sky-800 underline">
    Takaisin jonoon
  </Link>
);

export default async function RequestPage({
  params,
  searchParams,
}: PageProps<'/tyonjohto/pyynnot/[id]'>) {
  const user = await requireRole('supervisor');
  const { id } = await params;
  const { virhe, maaratty, aiempi } = await searchParams;
  const detail = await getRequestDetail(id);

  const header = <AppHeader title="Työnjohto" userLabel={user.email} wide />;
  if (!detail) {
    return (
      <>
        {header}
        <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-6 py-10">
          <h1 className="text-2xl font-semibold">Pyyntöä ei löytynyt</h1>
          {backLink}
        </main>
      </>
    );
  }

  const now = new Date();
  const matchRequest = buildMatchRequest(detail, now);
  const blockReason = assignBlockReason(detail, now);
  const isOpen = isOpenStatus(detail.status);
  const [workers, timeline] = await Promise.all([
    isOpen ? getMatchingWorkers() : Promise.resolve([]),
    getDayTimeline(matchRequest.range.start),
  ]);
  const ranking = isOpen ? rankCandidates(matchRequest, workers) : null;
  const justAssigned = maaratty === '1' && detail.status === 'approved';
  const previousWorkerName =
    justAssigned && typeof aiempi === 'string' ? await getWorkerName(aiempi) : null;

  return (
    <>
      {header}
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-10">
        {backLink}
        <h1 className="text-2xl font-semibold">Muutospyyntö: {detail.site.name}</h1>
        {typeof virhe === 'string' && <Banner tone="error">{assignErrorMessage(virhe)}</Banner>}

        {justAssigned && (
          <AssignmentConfirmation detail={detail} previousWorkerName={previousWorkerName} />
        )}

        <RequestDetails detail={detail} urgency={matchRequest.urgency} now={now} />

        <section aria-labelledby="timeline-heading" className="flex flex-col gap-3">
          <h2 id="timeline-heading" className="text-lg font-semibold">
            Päivän vuorot
          </h2>
          <p className="text-sm">Pyydetty aika: {formatBookingTime(matchRequest.range)}</p>
          <DayTimeline
            day={matchRequest.range.start}
            rows={timeline}
            highlight={matchRequest.range}
            markBookingId={detail.booking.id}
          />
        </section>

        {blockReason && !justAssigned && <Banner tone="info">{blockReason}.</Banner>}

        {ranking && (
          <>
            <section aria-labelledby="candidates-heading" className="flex flex-col gap-3">
              <h2 id="candidates-heading" className="text-lg font-semibold">
                Sopivat siivoojat
              </h2>
              <CandidateList
                requestId={detail.id}
                candidates={ranking.eligible}
                canAssign={blockReason === null}
              />
            </section>
            <section aria-labelledby="near-heading" className="flex flex-col gap-3">
              <h2 id="near-heading" className="text-lg font-semibold">
                Lähes sopivat
              </h2>
              <NearMatchList nearMatches={ranking.nearMatches} />
            </section>
          </>
        )}
      </main>
    </>
  );
}
