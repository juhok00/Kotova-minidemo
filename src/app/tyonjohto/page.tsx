import Link from 'next/link';
import { AUTO_RESET_NOTICE, AUTO_RESET_PARAM, requireRole } from '@/features/auth';
import { formatHelsinkiDate } from '@/features/bookings';
import { getDashboard, QueueTable, SummaryCards, TodayTable } from '@/features/supervisor';
import { addHelsinkiDays, helsinkiDateInput, helsinkiDayFromParam } from '@/shared/time';
import { Banner } from '@/shared/ui';

function dayHref(day: Date): string {
  return `/tyonjohto?paiva=${helsinkiDateInput(day)}#paivan-vuorot`;
}

export default async function SupervisorPage({ searchParams }: PageProps<'/tyonjohto'>) {
  await requireRole('supervisor');
  const params = await searchParams;
  const { palautettu, virhe, paiva } = params;
  const now = new Date();
  const day = helsinkiDayFromParam(paiva, now);
  const isToday = helsinkiDateInput(day) === helsinkiDateInput(now);
  const dashboard = await getDashboard(now, day);
  const linkClass =
    'rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 hover:bg-slate-100';

  return (
    <>
      <h1 className="text-2xl font-semibold">Jono</h1>
      {palautettu === '1' && <Banner tone="success">Demodata palautettu.</Banner>}
      {params[AUTO_RESET_PARAM] === '1' && <Banner tone="info">{AUTO_RESET_NOTICE}</Banner>}
      {virhe === 'palautus' && <Banner tone="error">Demodatan palautus epäonnistui.</Banner>}
      <SummaryCards summary={dashboard.summary} />
      <section data-tour="queue" aria-labelledby="queue-heading" className="flex flex-col gap-3">
        <h2 id="queue-heading" className="text-lg font-semibold">
          Avoimet muutospyynnöt
        </h2>
        <QueueTable rows={dashboard.rows} now={now} />
      </section>
      <section
        id="paivan-vuorot"
        aria-labelledby="today-heading"
        className="flex scroll-mt-4 flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="today-heading" className="text-lg font-semibold">
            {isToday ? 'Tänään' : 'Vuorot'}, {formatHelsinkiDate(day)}
          </h2>
          <nav aria-label="Päivän valinta" className="flex gap-2">
            <Link href={dayHref(addHelsinkiDays(day, -1))} className={linkClass}>
              ‹ Edellinen päivä
            </Link>
            <Link
              href={dayHref(now)}
              aria-current={isToday ? 'date' : undefined}
              className={isToday ? `${linkClass} border-sky-700 font-semibold` : linkClass}
            >
              Tänään
            </Link>
            <Link href={dayHref(addHelsinkiDays(day, 1))} className={linkClass}>
              Seuraava päivä ›
            </Link>
          </nav>
        </div>
        <TodayTable shifts={dashboard.dayShifts} isToday={isToday} />
      </section>
    </>
  );
}
