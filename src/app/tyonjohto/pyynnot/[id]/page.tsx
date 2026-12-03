import {
  ApproveSkipForm,
  AssignmentConfirmation,
  assignBlockReason,
  assignErrorMessage,
  buildMatchRequest,
  CandidateList,
  EventList,
  getMatchingWorkers,
  getRequestEvents,
  getSlotOffers,
  getWorkerNames,
  NearMatchList,
  OfferedSlots,
  proposalOptions,
  ProposeSlotsForm,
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
  const { virhe, maaratty, aiempi, poikkeus, hylatty, ehdotettu, valiin, paluu } =
    await searchParams;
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
  const isSkip = detail.kind === 'skip';
  const needsCleaner = isOpen && !isSkip;
  const [workers, timeline, events, workerNames, offers] = await Promise.all([
    needsCleaner ? getMatchingWorkers() : Promise.resolve([]),
    getDayTimeline(matchRequest.range.start),
    getRequestEvents(detail.id),
    getWorkerNames(),
    detail.status === 'awaiting_customer' ? getSlotOffers(detail.id) : Promise.resolve([]),
  ]);
  const ranking = needsCleaner ? rankCandidates(matchRequest, workers) : null;
  // Times can be proposed whenever the request could be assigned now (status new, not started).
  const proposals =
    needsCleaner && blockReason === null ? proposalOptions(matchRequest, workers) : null;

  const justAssigned = maaratty === '1' && detail.status === 'approved';
  const previousWorkerId = typeof aiempi === 'string' ? aiempi : null;
  const previousWorkerName = previousWorkerId ? (workerNames.get(previousWorkerId) ?? null) : null;
  const justRejected = hylatty === '1' && detail.status === 'rejected';
  const justProposed = ehdotettu === '1' && detail.status === 'awaiting_customer';
  const justSkipped = valiin === '1' && isSkip && detail.status === 'approved';
  const showStatusNote =
    blockReason && !justAssigned && !justRejected && !justProposed && !justSkipped;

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

      {justProposed && <Banner tone="success">Ajat ehdotettu asiakkaalle.</Banner>}
      {justSkipped && (
        <Banner tone="success">Väliin jättäminen hyväksytty. Käynti on peruttu.</Banner>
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
          <section
            data-tour="ranking"
            aria-labelledby="candidates-heading"
            className="flex flex-col gap-3"
          >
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
          <section
            data-tour="exceptions"
            aria-labelledby="near-heading"
            className="flex flex-col gap-3"
          >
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

      {isSkip && detail.status === 'new' && blockReason === null && (
        <section
          aria-labelledby="skip-heading"
          className="flex flex-col gap-3 rounded-md border border-slate-200 bg-white p-4"
        >
          <h2 id="skip-heading" className="text-lg font-semibold">
            Jätä käynti väliin
          </h2>
          <p className="text-sm">
            Asiakas pyytää jättämään tämän vakiokäynnin väliin. Hyväksyminen peruu varauksen ja
            siivoojan vuoron.
          </p>
          <ApproveSkipForm requestId={detail.id} returnPath={returnPath} />
        </section>
      )}

      {proposals && (
        <section
          data-tour="exceptions"
          aria-labelledby="propose-heading"
          className="flex flex-col gap-3 rounded-md border border-slate-200 bg-white p-4"
        >
          <h2 id="propose-heading" className="text-lg font-semibold">
            Ehdota asiakkaalle aikoja
          </h2>
          <ProposeSlotsForm
            requestId={detail.id}
            options={proposals}
            regularCleanerName={detail.regularCleaner?.name ?? null}
            returnPath={returnPath}
          />
        </section>
      )}

      {detail.status === 'awaiting_customer' && (
        <section aria-labelledby="offered-heading" className="flex flex-col gap-3">
          <h2 id="offered-heading" className="text-lg font-semibold">
            Asiakkaalle ehdotetut ajat
          </h2>
          <OfferedSlots offers={offers} />
        </section>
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
