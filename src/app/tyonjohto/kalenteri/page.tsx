import Link from 'next/link';
import { z } from 'zod';
import { getWorkerNames } from '@/features/assignment';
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
import { addHelsinkiDays, helsinkiDateInput, helsinkiDateTimeFromInput } from '@/shared/time';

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

export default async function CalendarPage({ searchParams }: PageProps<'/tyonjohto/kalenteri'>) {
  await requireRole('supervisor');
  const { kuukausi, paiva, siivooja } = await searchParams;
  const now = new Date();
  const month = monthStart(kuukausi, now);
  const weeks = monthWeeks(month);
  const range = { start: weeks[0], end: addHelsinkiDays(weeks[weeks.length - 1], 7) };
  const picked = typeof paiva === 'string' ? helsinkiDateTimeFromInput(paiva, '12:00') : null;
  const selectedDay = picked && picked >= range.start && picked < range.end ? picked : null;
  const workerId =
    typeof siivooja === 'string' && z.uuid().safeParse(siivooja).success ? siivooja : null;
  const [items, names] = await Promise.all([
    getCalendarItems(range, now, workerId),
    getWorkerNames(),
  ]);
  const workers = [...names.entries()].sort((a, b) => a[1].localeCompare(b[1], 'fi'));
  const [year, monthNumber] = monthParam(month).split('-').map(Number);
  const button =
    'rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 hover:bg-slate-100';
  // Every calendar link keeps the cleaner filter.
  const filterQuery = workerId ? `&siivooja=${workerId}` : '';
  const monthHref = (first: Date) =>
    `/tyonjohto/kalenteri?kuukausi=${monthParam(first)}${filterQuery}`;
  const returnPath = selectedDay
    ? `${monthHref(month)}&paiva=${helsinkiDateInput(selectedDay)}`
    : monthHref(month);

  // On wide screens the page is exactly one window high (the layout's main has py-8 = 4rem), so
  // the month never scrolls the page; the open week scrolls inside itself when space runs out.
  return (
    <div data-tour="calendar" className="flex flex-col gap-4 md:h-[calc(100dvh-4rem)]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">
          Kalenteri: {MONTHS[monthNumber - 1]} {year}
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
      {/* The filter shares the hint's row, so the calendar keeps its height. */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-slate-600">
          Valitse päivä: sen viikko aukeaa tuntinäkymäksi. Valitse sama päivä uudelleen sulkeaksesi.
        </p>
        <form method="get" className="flex items-center gap-2 text-sm">
          <input type="hidden" name="kuukausi" value={monthParam(month)} />
          {selectedDay && (
            <input type="hidden" name="paiva" value={helsinkiDateInput(selectedDay)} />
          )}
          <label htmlFor="calendar-worker" className="font-medium">
            Siivooja
          </label>
          <select
            id="calendar-worker"
            name="siivooja"
            defaultValue={workerId ?? ''}
            className="rounded-md border border-slate-300 bg-white px-2 py-1"
          >
            <option value="">Kaikki siivoojat</option>
            {workers.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-md border border-slate-300 bg-white px-3 py-1 text-slate-800 hover:bg-slate-100"
          >
            Näytä
          </button>
        </form>
      </div>
      <CalendarLegend />
      <div className="md:min-h-0 md:flex-1">
        <MonthGrid
          month={month}
          weeks={weeks}
          items={items}
          today={now}
          selectedDay={selectedDay}
          filterQuery={filterQuery}
          returnPath={returnPath}
        />
      </div>
    </div>
  );
}
