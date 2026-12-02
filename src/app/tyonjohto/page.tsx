import Link from 'next/link';
import { AppHeader, requireRole } from '@/features/auth';
import { DayTimeline, getDayTimeline } from '@/features/bookings';
import { getSupervisorQueue, RequestQueue } from '@/features/change-requests';
import { ResetDemoButton } from '@/features/demo';
import {
  addHelsinkiDays,
  formatHelsinkiDateTime,
  helsinkiDateInput,
  helsinkiDayFromParam,
} from '@/shared/time';
import { Banner } from '@/shared/ui';

function dayHref(day: Date): string {
  return `/tyonjohto?paiva=${helsinkiDateInput(day)}#aikajana`;
}

/** 'ti 8.12.2026' from 'ti 8.12.2026 klo 12.00'. */
function dayLabel(day: Date): string {
  return formatHelsinkiDateTime(day).split(' klo ')[0];
}

export default async function SupervisorPage({ searchParams }: PageProps<'/tyonjohto'>) {
  const user = await requireRole('supervisor');
  const { paiva, palautettu, virhe } = await searchParams;
  const now = new Date();
  const day = helsinkiDayFromParam(paiva, now);
  const [queue, timeline] = await Promise.all([getSupervisorQueue(now), getDayTimeline(day)]);

  const linkClass = 'font-medium text-sky-800 underline';
  return (
    <>
      <AppHeader title="Työvuorosuunnittelija" userLabel={user.email} wide />
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">Työvuorosuunnittelija</h1>
          <ResetDemoButton />
        </div>
        {palautettu === '1' && <Banner tone="success">Demodata palautettu.</Banner>}
        {virhe === 'palautus' && <Banner tone="error">Demodatan palautus epäonnistui.</Banner>}

        <section aria-labelledby="queue-heading" className="flex flex-col gap-3">
          <h2 id="queue-heading" className="text-lg font-semibold">
            Avoimet muutospyynnöt
          </h2>
          <RequestQueue items={queue} now={now} />
        </section>

        <section id="aikajana" aria-labelledby="timeline-heading" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="timeline-heading" className="text-lg font-semibold">
              Päivän vuorot: {dayLabel(day)}
            </h2>
            <nav aria-label="Päivän valinta" className="flex gap-4 text-sm">
              <Link href={dayHref(addHelsinkiDays(day, -1))} className={linkClass}>
                Edellinen päivä
              </Link>
              <Link href={dayHref(now)} className={linkClass}>
                Tänään
              </Link>
              <Link href={dayHref(addHelsinkiDays(day, 1))} className={linkClass}>
                Seuraava päivä
              </Link>
            </nav>
          </div>
          <DayTimeline day={day} rows={timeline} />
        </section>
      </main>
    </>
  );
}
