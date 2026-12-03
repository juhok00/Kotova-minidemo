import Link from 'next/link';
import { helsinkiDateInput, isoWeekNumberInHelsinki } from '@/shared/time';
import { dayCounts, monthParam, weekDays, type CalendarItem, type DayCounts } from '../layout';
import { WeekGrid } from './WeekGrid';

const WEEKDAYS = ['ma', 'ti', 'ke', 'to', 'pe', 'la', 'su'] as const;

function countText(counts: DayCounts) {
  return {
    shifts: `${counts.shifts} ${counts.shifts === 1 ? 'vuoro' : 'vuoroa'}`,
    requests: `${counts.requests} ${counts.requests === 1 ? 'pyyntö' : 'pyyntöä'}`,
  };
}

/** The counts of a day as full-width labels, for a week row with room. */
function FullCounts({ counts }: { counts: DayCounts }) {
  const text = countText(counts);
  const label = 'mt-1 block truncate rounded px-1 text-[11px]';
  return (
    <>
      {counts.shifts > 0 && (
        <span className={`${label} bg-sky-100 text-sky-900`}>{text.shifts}</span>
      )}
      {counts.requests > 0 && (
        <span className={`${label} bg-orange-100 text-orange-900`}>{text.requests}</span>
      )}
      {counts.noFit > 0 && <span className={`${label} bg-red-100 text-red-900`}>ei sopivaa</span>}
    </>
  );
}

/** The counts of a day as small number badges, for a compact week row (screen readers get the words). */
function CompactCounts({ counts }: { counts: DayCounts }) {
  const text = countText(counts);
  const badge = 'rounded px-1 text-[11px] leading-4';
  return (
    <>
      {counts.shifts > 0 && (
        <span className={`${badge} bg-sky-100 text-sky-900`}>
          <span aria-hidden="true">{counts.shifts}</span>
          <span className="sr-only">{text.shifts}</span>
        </span>
      )}
      {counts.requests > 0 && (
        <span className={`${badge} bg-orange-100 text-orange-900`}>
          <span aria-hidden="true">{counts.requests}</span>
          <span className="sr-only">{text.requests}</span>
        </span>
      )}
      {counts.noFit > 0 && (
        <span className={`${badge} bg-red-100 text-red-900`}>
          <span aria-hidden="true">!</span>
          <span className="sr-only">ei sopivaa</span>
        </span>
      )}
    </>
  );
}

/**
 * Month as week rows. The week of the selected day opens into the hourly view right under its
 * row; clicking the selected day again closes it. On wide screens the grid fills the height its
 * parent gives: with no week open the rows share it, with a week open the other rows shrink to
 * one compact line and the open week takes the rest.
 */
export function MonthGrid({
  month,
  weeks,
  items,
  today,
  selectedDay,
  filterQuery,
  returnPath,
}: {
  month: Date;
  weeks: readonly Date[];
  items: readonly CalendarItem[];
  today: Date;
  selectedDay: Date | null;
  /** Query kept on every day link, for example the cleaner filter ('&siivooja=<id>' or ''). */
  filterQuery: string;
  /** The calendar URL, so the detail pages can link back to it. */
  returnPath: string | null;
}) {
  const monthKey = monthParam(month);
  const todayKey = helsinkiDateInput(today);
  const selectedKey = selectedDay ? helsinkiDateInput(selectedDay) : null;
  const anyOpen = selectedKey !== null;
  return (
    <div className="flex flex-col gap-2 md:h-full md:min-h-0">
      <div
        className="grid shrink-0 grid-cols-[3rem_repeat(7,minmax(0,1fr))] px-1 text-xs text-slate-500"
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
        const compact = anyOpen && !open;
        const sectionSize = open
          ? 'flex flex-col md:min-h-0 md:flex-1'
          : compact
            ? 'shrink-0'
            : 'md:flex md:min-h-14 md:flex-1 md:flex-col';
        return (
          <section
            key={helsinkiDateInput(monday)}
            aria-label={`Viikko ${isoWeekNumberInHelsinki(monday)}`}
            className={`overflow-hidden rounded-lg border bg-white ${sectionSize} ${open ? 'border-sky-500' : 'border-slate-200'}`}
          >
            <div
              className={`grid shrink-0 grid-cols-[3rem_repeat(7,minmax(0,1fr))] ${
                !anyOpen ? 'md:flex-1' : ''
              }`}
            >
              <span className="flex items-center px-2 text-xs text-slate-500">
                {isoWeekNumberInHelsinki(monday)}
              </span>
              {days.map((day) => {
                const key = helsinkiDateInput(day);
                const counts = dayCounts(items, day);
                const inMonth = monthParam(day) === monthKey;
                const selected = key === selectedKey;
                const href = selected
                  ? `/tyonjohto/kalenteri?kuukausi=${monthKey}${filterQuery}`
                  : `/tyonjohto/kalenteri?kuukausi=${monthKey}&paiva=${key}${filterQuery}#viikko-auki`;
                return (
                  <Link
                    key={key}
                    href={href}
                    aria-current={selected ? 'date' : undefined}
                    className={`overflow-hidden border-l border-slate-100 px-2 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-sky-700 ${
                      compact ? 'flex items-center gap-1 py-1' : 'min-h-20 py-1.5 md:min-h-0'
                    } ${selected ? 'bg-sky-50' : ''}`}
                  >
                    <span
                      className={`text-sm font-semibold ${!inMonth ? 'text-slate-300' : ''} ${
                        key === todayKey ? 'rounded-full bg-sky-700 px-2 text-white' : ''
                      }`}
                    >
                      {Number(key.slice(8, 10))}
                    </span>
                    {key === todayKey && <span className="sr-only"> (tänään)</span>}
                    {compact ? <CompactCounts counts={counts} /> : <FullCounts counts={counts} />}
                  </Link>
                );
              })}
            </div>
            {open && selectedDay && (
              <div
                id="viikko-auki"
                className="scroll-mt-4 border-t border-slate-200 p-2 md:min-h-0 md:flex-1"
              >
                <WeekGrid
                  days={days}
                  items={items}
                  today={today}
                  selectedDay={selectedDay}
                  returnPath={returnPath}
                />
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
