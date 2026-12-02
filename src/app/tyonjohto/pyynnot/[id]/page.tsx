import Link from 'next/link';
import {
  AssignmentConfirmation,
  assignBlockReason,
  assignErrorMessage,
  buildMatchRequest,
  CandidateList,
  EventList,
  getMatchingWorkers,
  getRequestEvents,
  getWorkerNames,
  NearMatchList,
  RejectForm,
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
  const { virhe, maaratty, aiempi, ohitus, hylatty } = await searchParams;
  const detail = await getRequestDetail(id);

  const header = <AppHeader title="Työvuorosuunnittelija" userLabel={user.email} wide />;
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
  const [workers, timeline, events, workerNames] = await Promise.all([
    isOpen ? getMatchingWorkers() : Promise.resolve([]),
    getDayTimeline(matchRequest.range.start),
    getRequestEvents(detail.id),
    getWorkerNames(),
  ]);
  const ranking = isOpen ? rankCandidates(matchRequest, workers) : null;

  const justAssigned = maaratty === '1' && detail.status === 'approved';
  const previousWorkerId = typeof aiempi === 'string' ? aiempi : null;
  const previousWorkerName = previousWorkerId ? (workerNames.get(previousWorkerId) ?? null) : null;
  const justRejected = hylatty === '1' && detail.status === 'rejected';
  const showStatusNote = blockReason && !justAssigned && !justRejected;

  return (
    <>
      {header}
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-10">
        {backLink}
        <h1 className="text-2xl font-semibold">Muutospyyntö: {detail.site.name}</h1>
        {typeof virhe === 'string' && <Banner tone="error">{assignErrorMessage(virhe)}</Banner>}
        {justAssigned && (
          <AssignmentConfirmation
            detail={detail}
            previousWorkerId={previousWorkerId}
            previousWorkerName={previousWorkerName}
            override={ohitus === '1'}
          />
        )}
        {justRejected && (
          <Banner tone="success">
            Pyyntö hylätty. Asiakas näkee perustelun: {detail.decisionReason}
          </Banner>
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

        {showStatusNote && <Banner tone="info">{blockReason}.</Banner>}

        {ranking && (
          <>
            <section aria-labelledby="candidates-heading" className="flex flex-col gap-3">
              <h2 id="candidates-heading" className="text-lg font-semibold">
                Sopivat siivoojat
              </h2>
              <CandidateList
                requestId={detail.id}
                candidates={ranking.eligible}
                urgency={matchRequest.urgency}
                canAssign={blockReason === null}
              />
            </section>
            <section aria-labelledby="near-heading" className="flex flex-col gap-3">
              <h2 id="near-heading" className="text-lg font-semibold">
                Lähes sopivat
              </h2>
              <NearMatchList
                requestId={detail.id}
                nearMatches={ranking.nearMatches}
                urgency={matchRequest.urgency}
                canAssign={blockReason === null}
              />
            </section>
          </>
        )}

        {isOpen && (
          <section
            aria-labelledby="reject-heading"
            className="flex flex-col gap-3 rounded-md border border-slate-200 bg-white p-4"
          >
            <h2 id="reject-heading" className="text-lg font-semibold">
              Hylkää pyyntö
            </h2>
            <RejectForm requestId={detail.id} />
          </section>
        )}

        <section aria-labelledby="events-heading" className="flex flex-col gap-3">
          <h2 id="events-heading" className="text-lg font-semibold">
            Tapahtumat
          </h2>
          <EventList events={events} workerNames={workerNames} />
        </section>
      </main>
    </>
  );
}
