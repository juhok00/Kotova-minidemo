import Link from 'next/link';
import { z } from 'zod';
import { getWorkerNames } from '@/features/assignment';
import { requireRole } from '@/features/auth';
import { CalendarLegend, getCalendarItems, WeekGrid, weekDays } from '@/features/calendar';
import {
  addHelsinkiDays,
  helsinkiDateInput,
  helsinkiDayFromParam,
  isoWeekNumberInHelsinki,
} from '@/shared/time';

function shortDay(day: Date): string {
  const [, month, date] = helsinkiDateInput(day).split('-').map(Number);
  return `${date}.${month}.`;
}

export default async function WeekCalendarPage({
  searchParams,
}: PageProps<'/tyonjohto/kalenteri'>) {
  await requireRole('supervisor');
  const { viikko, siivooja } = await searchParams;
  const now = new Date();
  const days = weekDays(helsinkiDayFromParam(viikko, now));
  const workerId =
    typeof siivooja === 'string' && z.uuid().safeParse(siivooja).success ? siivooja : null;
  const range = { start: days[0], end: addHelsinkiDays(days[0], 7) };
  const [items, names] = await Promise.all([
    getCalendarItems(range, now, workerId),
    getWorkerNames(),
  ]);
  const workers = [...names.entries()].sort((a, b) => a[1].localeCompare(b[1], 'fi'));
  const year = helsinkiDateInput(days[6]).slice(0, 4);
  const filter = workerId ? `&siivooja=${workerId}` : '';
  const weekHref = (day: Date) => `/tyonjohto/kalenteri?viikko=${helsinkiDateInput(day)}${filter}`;
  const button =
    'rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 hover:bg-slate-100';

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">
          Kalenteri: viikko {isoWeekNumberInHelsinki(days[0])}
          <span className="ml-2 text-base font-normal text-slate-600">
            ma {shortDay(days[0])} - su {shortDay(days[6])}
            {year}
          </span>
        </h1>
        <nav aria-label="Viikon valinta" className="flex flex-wrap gap-2">
          <Link href={weekHref(addHelsinkiDays(days[0], -7))} className={button}>
            ‹ Edellinen viikko
          </Link>
          <Link href={weekHref(now)} className={button}>
            Tämä viikko
          </Link>
          <Link href={weekHref(addHelsinkiDays(days[0], 7))} className={button}>
            Seuraava viikko ›
          </Link>
        </nav>
      </div>
      <form method="get" className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="viikko" value={helsinkiDateInput(days[0])} />
        <label className="flex flex-col text-sm">
          <span className="font-medium">Siivooja</span>
          <select
            name="siivooja"
            defaultValue={workerId ?? ''}
            className="mt-1 rounded-md border border-slate-300 bg-white px-3 py-1.5"
          >
            <option value="">Kaikki siivoojat</option>
            {workers.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={button}>
          Näytä
        </button>
      </form>
      <CalendarLegend />
      <WeekGrid days={days} items={items} today={now} />
    </>
  );
}
