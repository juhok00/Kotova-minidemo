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
import { requireRole } from '@/features/auth';
import {
  DayTimeline,
  formatBookingTime,
  formatHelsinkiDate,
  formatTasks,
  formatTimeRange,
  getDayTimeline,
} from '@/features/bookings';
import {
  affectedStartOf,
  describeRequest,
  getRequestDetail,
  isOpenStatus,
  RequestDetails,
  StatusBadge,
  UrgencyBadge,
} from '@/features/change-requests';
import { rankCandidates } from '@/features/matching';
import { safeReturnPath } from '@/shared/navigation';
import { BackLink, Banner } from '@/shared/ui';

export default async function RequestPage({
  params,
  searchParams,
}: PageProps<'/tyonjohto/pyynnot/[id]'>) {
  await requireRole('supervisor');
  const { id } = await params;
  const { virhe, maaratty, aiempi, poikkeus, hylatty, paluu } = await searchParams;
  const returnPath = safeReturnPath(paluu);
  const backLink = <BackLink returnPath={returnPath} />;
  const detail = await getRequestDetail(id);

  if (!detail) {
    return (
      <>
        {backLink}
        <h1 className="text-2xl font-semibold">Pyyntöä ei löytynyt</h1>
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
      {backLink}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Muutospyyntö: {detail.site.name}</h1>
          <p className="text-sm text-slate-600">
            {detail.customerName}, {detail.site.address}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <UrgencyBadge
            urgency={matchRequest.urgency}
            affectedStart={affectedStartOf(detail.booking.range.start, detail.requestedStart)}
            now={now}
          />
          <StatusBadge status={detail.status} />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500 uppercase">Nyt</p>
          <p className="font-semibold">
            {formatHelsinkiDate(detail.booking.range.start)},{' '}
            {formatTimeRange(detail.booking.range)}
          </p>
          <p className="text-sm text-slate-600">
            {formatTasks(detail.booking.tasks)} · {detail.currentWorker?.name ?? 'Ei siivoojaa'}
          </p>
        </div>
        <div className="rounded-lg border-2 border-orange-300 bg-white p-4">
          <p className="text-xs font-medium text-orange-700 uppercase">Pyydetty</p>
          <p className="font-semibold">
            {formatHelsinkiDate(matchRequest.range.start)}, {formatTimeRange(matchRequest.range)}
          </p>
          <p className="text-sm text-slate-600">{describeRequest(detail).join(' · ')}</p>
        </div>
      </div>
      {typeof virhe === 'string' && <Banner tone="error">{assignErrorMessage(virhe)}</Banner>}
      {justAssigned && (
        <AssignmentConfirmation
          detail={detail}
          previousWorkerId={previousWorkerId}
          previousWorkerName={previousWorkerName}
          override={poikkeus === '1'}
          returnPath={returnPath}
        />
      )}
      {justRejected && (
        <Banner tone="success">
          Pyyntö hylätty. Asiakas näkee perustelun: {detail.decisionReason}
        </Banner>
      )}

      <RequestDetails detail={detail} />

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
              returnPath={returnPath}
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
              returnPath={returnPath}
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
          <RejectForm requestId={detail.id} returnPath={returnPath} />
        </section>
      )}

      <section aria-labelledby="events-heading" className="flex flex-col gap-3">
        <h2 id="events-heading" className="text-lg font-semibold">
          Tapahtumat
        </h2>
        <EventList events={events} workerNames={workerNames} />
      </section>
    </>
  );
}
