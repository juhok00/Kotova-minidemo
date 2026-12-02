import Link from 'next/link';
import { helsinkiDateInput, isoWeekNumberInHelsinki } from '@/shared/time';
import { dayCounts, monthParam, weekDays, type CalendarItem } from '../layout';
import { WeekGrid } from './WeekGrid';

const WEEKDAYS = ['ma', 'ti', 'ke', 'to', 'pe', 'la', 'su'] as const;

/**
 * Month as compact week rows. The week of the selected day opens into the hourly view right
 * under its row; clicking the selected day again closes it.
 */
export function MonthGrid({
  month,
  weeks,
  items,
  today,
  selectedDay,
}: {
  month: Date;
  weeks: readonly Date[];
  items: readonly CalendarItem[];
  today: Date;
  selectedDay: Date | null;
}) {
  const monthKey = monthParam(month);
  const todayKey = helsinkiDateInput(today);
  const selectedKey = selectedDay ? helsinkiDateInput(selectedDay) : null;
  return (
    <div className="flex flex-col gap-2">
      <div
        className="grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] px-1 text-xs text-slate-500"
        aria-hidden="true"
      >
        <span>Vko</span>
        {WEEKDAYS.map((weekday) => (
          <span key={weekday} className="px-2">
            {weekday}
          </span>
        ))}
      </div>
      {weeks.map((monday) => {
        const days = weekDays(monday);
        const open = days.some((day) => helsinkiDateInput(day) === selectedKey);
        return (
          <section
            key={helsinkiDateInput(monday)}
            aria-label={`Viikko ${isoWeekNumberInHelsinki(monday)}`}
            className={`overflow-hidden rounded-lg border bg-white ${open ? 'border-sky-500' : 'border-slate-200'}`}
          >
            <div className="grid grid-cols-[3rem_repeat(7,minmax(0,1fr))]">
              <span className="flex items-center px-2 text-xs text-slate-500">
                {isoWeekNumberInHelsinki(monday)}
              </span>
              {days.map((day) => {
                const key = helsinkiDateInput(day);
                const counts = dayCounts(items, day);
                const inMonth = monthParam(day) === monthKey;
                const selected = key === selectedKey;
                const href = selected
                  ? `/tyonjohto/testikalenteri?kuukausi=${monthKey}`
                  : `/tyonjohto/testikalenteri?kuukausi=${monthKey}&paiva=${key}#viikko-auki`;
                return (
                  <Link
                    key={key}
                    href={href}
                    aria-current={selected ? 'date' : undefined}
                    className={`min-h-20 border-l border-slate-100 px-2 py-1.5 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-sky-700 ${
                      selected ? 'bg-sky-50' : ''
                    }`}
                  >
                    <span
                      className={`text-sm font-semibold ${!inMonth ? 'text-slate-300' : ''} ${
                        key === todayKey ? 'rounded-full bg-sky-700 px-2 text-white' : ''
                      }`}
                    >
                      {Number(key.slice(8, 10))}
                    </span>
                    {key === todayKey && <span className="sr-only"> (tänään)</span>}
                    {counts.shifts > 0 && (
                      <span className="mt-1 block truncate rounded bg-sky-100 px-1 text-[11px] text-sky-900">
                        {counts.shifts} {counts.shifts === 1 ? 'vuoro' : 'vuoroa'}
                      </span>
                    )}
                    {counts.requests > 0 && (
                      <span className="mt-1 block truncate rounded bg-orange-100 px-1 text-[11px] text-orange-900">
                        {counts.requests} {counts.requests === 1 ? 'pyyntö' : 'pyyntöä'}
                      </span>
                    )}
                    {counts.noFit > 0 && (
                      <span className="mt-1 block truncate rounded bg-red-100 px-1 text-[11px] text-red-900">
                        ei sopivaa
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
            {open && selectedDay && (
              <div id="viikko-auki" className="scroll-mt-4 border-t border-slate-200 p-2">
                <WeekGrid days={days} items={items} today={today} selectedDay={selectedDay} />
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
