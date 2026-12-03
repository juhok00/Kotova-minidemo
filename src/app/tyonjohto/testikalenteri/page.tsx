import Link from 'next/link';
import { requireRole } from '@/features/auth';
import {
  CalendarLegend,
  getCalendarItems,
  MonthGrid,
  monthParam,
  monthStart,
  monthWeeks,
  shiftMonth,
} from '@/features/calendar';
import { addHelsinkiDays, helsinkiDateTimeFromInput } from '@/shared/time';

const MONTHS = [
  'tammikuu',
  'helmikuu',
  'maaliskuu',
  'huhtikuu',
  'toukokuu',
  'kesäkuu',
  'heinäkuu',
  'elokuu',
  'syyskuu',
  'lokakuu',
  'marraskuu',
  'joulukuu',
] as const;

export default async function MonthCalendarPage({
  searchParams,
}: PageProps<'/tyonjohto/testikalenteri'>) {
  await requireRole('supervisor');
  const { kuukausi, paiva } = await searchParams;
  const now = new Date();
  const month = monthStart(kuukausi, now);
  const weeks = monthWeeks(month);
  const range = { start: weeks[0], end: addHelsinkiDays(weeks[weeks.length - 1], 7) };
  const picked = typeof paiva === 'string' ? helsinkiDateTimeFromInput(paiva, '12:00') : null;
  const selectedDay = picked && picked >= range.start && picked < range.end ? picked : null;
  const items = await getCalendarItems(range, now);
  const [year, monthNumber] = monthParam(month).split('-').map(Number);
  const button =
    'rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 hover:bg-slate-100';
  const monthHref = (first: Date) => `/tyonjohto/testikalenteri?kuukausi=${monthParam(first)}`;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">
          Testikalenteri: {MONTHS[monthNumber - 1]} {year}
        </h1>
        <nav aria-label="Kuukauden valinta" className="flex flex-wrap gap-2">
          <Link href={monthHref(shiftMonth(month, -1))} className={button}>
            ‹ Edellinen kuukausi
          </Link>
          <Link href={monthHref(now)} className={button}>
            Tämä kuukausi
          </Link>
          <Link href={monthHref(shiftMonth(month, 1))} className={button}>
            Seuraava kuukausi ›
          </Link>
        </nav>
      </div>
      <p className="text-sm text-slate-600">
        Valitse päivä: sen viikko aukeaa tuntinäkymäksi. Valitse sama päivä uudelleen sulkeaksesi.
      </p>
      <CalendarLegend />
      <MonthGrid month={month} weeks={weeks} items={items} today={now} selectedDay={selectedDay} />
    </>
  );
}
