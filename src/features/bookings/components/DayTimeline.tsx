import type { TimeRange } from '@/features/matching';
import {
  positionInWindow,
  timelineItemLabel,
  timelineLayout,
  timelineWindow,
  type PositionedItem,
  type TimelineRow,
} from '../timeline';

const HOUR_MARKS = [6, 8, 10, 12, 14, 16, 18, 20, 22];

const ITEM_CLASSES: Readonly<Record<PositionedItem['kind'], string>> = {
  shift: 'top-1 h-7 border border-sky-400 bg-sky-100 text-sky-950',
  reserve: 'bottom-1 h-5 border border-dashed border-green-600 bg-green-50 text-green-900',
  absence: 'bottom-1 h-5 border border-slate-400 bg-slate-200 text-slate-800',
};

const CURRENT_SHIFT_CLASSES = 'top-1 h-7 border-2 border-sky-900 bg-sky-700 text-white';

type DayTimelineProps = {
  day: Date;
  rows: readonly TimelineRow[];
  /** The requested new time, drawn as a band across every row. */
  highlight?: TimeRange;
  /** The booking whose current shift is marked "tämä varaus". */
  markBookingId?: string;
};

function itemText(item: PositionedItem, markBookingId: string | undefined): string {
  const label = timelineItemLabel(item);
  return item.kind === 'shift' && item.bookingId === markBookingId
    ? `${label} (tämä varaus)`
    : label;
}

/**
 * One row per cleaner for one Helsinki day. Blocks are placed by time but every block carries
 * its own text, so the content is readable without the visual layout.
 */
export function DayTimeline({ day, rows, highlight, markBookingId }: DayTimelineProps) {
  const window = timelineWindow(day);
  const band = highlight ? positionInWindow(highlight, window) : null;
  const markPosition = (hour: number) => ((hour - 6) / 17) * 100; // window is 06:00 to 23:00, 17 h of wall clock

  return (
    <div className="flex flex-col gap-1 overflow-x-auto">
      <div className="flex min-w-[48rem]" aria-hidden="true">
        <div className="w-36 shrink-0" />
        <div className="relative h-5 flex-1 text-xs text-slate-500">
          {HOUR_MARKS.map((hour) => (
            <span
              key={hour}
              className="absolute -translate-x-1/2"
              style={{ left: `${markPosition(hour)}%` }}
            >
              {hour}
            </span>
          ))}
        </div>
      </div>
      <ul className="flex min-w-[48rem] flex-col gap-1">
        {rows.map((row) => {
          const items = timelineLayout(row.items, day);
          return (
            <li key={row.workerId} className="flex items-stretch">
              <p className="w-36 shrink-0 py-2 pr-2 text-sm font-medium">{row.name}</p>
              <div className="relative h-14 flex-1 rounded border border-slate-200 bg-white">
                {HOUR_MARKS.map((hour) => (
                  <span
                    key={hour}
                    aria-hidden="true"
                    className="absolute inset-y-0 border-l border-slate-100"
                    style={{ left: `${markPosition(hour)}%` }}
                  />
                ))}
                {band && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 border-x-2 border-amber-500 bg-amber-100/70"
                    style={{ left: `${band.leftPercent}%`, width: `${band.widthPercent}%` }}
                  />
                )}
                {items.length === 0 ? (
                  <span className="sr-only">Ei vuoroja</span>
                ) : (
                  <ul>
                    {items.map((item, index) => {
                      const text = itemText(item, markBookingId);
                      const isCurrent = item.kind === 'shift' && item.bookingId === markBookingId;
                      return (
                        <li
                          key={`${item.kind}-${index}`}
                          title={text}
                          className={`absolute truncate rounded px-1 text-xs leading-5 ${
                            isCurrent ? CURRENT_SHIFT_CLASSES : ITEM_CLASSES[item.kind]
                          }`}
                          style={{ left: `${item.leftPercent}%`, width: `${item.widthPercent}%` }}
                        >
                          {text}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <ul className="mt-2 flex flex-wrap gap-4 text-xs text-slate-700" aria-label="Selitteet">
        <li className="flex items-center gap-1">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-4 border border-sky-400 bg-sky-100"
          />
          Vuoro
        </li>
        {markBookingId && (
          <li className="flex items-center gap-1">
            <span aria-hidden="true" className="inline-block h-3 w-4 bg-sky-700" />
            Tämä varaus nyt
          </li>
        )}
        <li className="flex items-center gap-1">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-4 border border-dashed border-green-600 bg-green-50"
          />
          Reservissä
        </li>
        <li className="flex items-center gap-1">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-4 border border-slate-400 bg-slate-200"
          />
          Poissa
        </li>
        {band && (
          <li className="flex items-center gap-1">
            <span
              aria-hidden="true"
              className="inline-block h-3 w-4 border-x-2 border-amber-500 bg-amber-100"
            />
            Pyydetty aika
          </li>
        )}
      </ul>
    </div>
  );
}
