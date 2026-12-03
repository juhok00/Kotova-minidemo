import type { CSSProperties } from 'react';
import { helsinkiDateInput } from '@/shared/time';
import { CALENDAR_HOURS, layoutDay, type CalendarItem } from '../layout';
import { CalendarBlock } from './CalendarBlock';

const WEEKDAYS = ['ma', 'ti', 'ke', 'to', 'pe', 'la', 'su'] as const;
const HOUR_HEIGHT_PX = 44;
/** On wide screens an hour never gets smaller than this; below it the grid scrolls inside. */
const MIN_FILL_HOUR_HEIGHT_PX = 28;
/** Blocks that start below this point of the day open their hover card upwards. */
const OPEN_UPWARDS_FROM_PERCENT = 60;

function dayLabel(day: Date, index: number): string {
  const [, month, date] = helsinkiDateInput(day).split('-').map(Number);
  return `${WEEKDAYS[index]} ${date}.${month}.`;
}

/** One background per column: today wins over the selected day, like in the header. */
function columnBackground(key: string, todayKey: string, selectedKey: string | null): string {
  if (key === todayKey) return 'bg-sky-50/40';
  if (key === selectedKey) return 'bg-sky-50/60';
  return '';
}

/**
 * Hourly week view, 07:00 to 22:00, one column per day, opened from the month calendar. On wide
 * screens the hours share the height the parent gives, at least 28 px each, and the grid scrolls
 * inside itself; on narrow screens every hour is 44 px and the page scrolls.
 */
export function WeekGrid({
  days,
  items,
  today,
  selectedDay,
  returnPath,
}: {
  days: readonly Date[];
  items: readonly CalendarItem[];
  today: Date;
  selectedDay?: Date;
  /** The calendar URL, so the detail pages can link back to it. */
  returnPath: string | null;
}) {
  const todayKey = helsinkiDateInput(today);
  const selectedKey = selectedDay ? helsinkiDateInput(selectedDay) : null;
  const hoursStyle = {
    '--hours-height': `${CALENDAR_HOURS * HOUR_HEIGHT_PX}px`,
    '--hours-min-height': `${CALENDAR_HOURS * MIN_FILL_HOUR_HEIGHT_PX}px`,
  } as CSSProperties;
  const hoursClass = 'h-[var(--hours-height)] md:h-auto md:min-h-[var(--hours-min-height)]';
  const hourTop = (hour: number) => `${(hour / CALENDAR_HOURS) * 100}%`;
  return (
    <div className="overflow-x-auto md:h-full md:overflow-auto">
      <div
        className="grid min-w-[56rem] grid-cols-[3rem_repeat(7,minmax(0,1fr))] rounded-lg border border-slate-200 bg-white md:h-full md:grid-rows-[auto_1fr]"
        style={hoursStyle}
      >
        <div className="border-b border-slate-200" />
        {days.map((day, index) => {
          const key = helsinkiDateInput(day);
          return (
            <div
              key={key}
              className={`border-b border-l border-slate-200 px-2 py-2 text-center text-xs font-semibold ${
                key === todayKey
                  ? 'bg-sky-700 text-white'
                  : key === selectedKey
                    ? 'bg-sky-50'
                    : 'bg-slate-50'
              }`}
            >
              {dayLabel(day, index)}
              {key === todayKey && <span className="sr-only"> (tänään)</span>}
            </div>
          );
        })}
        <div className={`relative ${hoursClass}`} aria-hidden="true">
          {Array.from({ length: CALENDAR_HOURS }, (_, hour) => (
            <span
              key={hour}
              className="absolute right-1 -translate-y-1/2 text-[11px] text-slate-400"
              style={{ top: hourTop(hour) }}
            >
              {hour === 0 ? '' : `${7 + hour}`}
            </span>
          ))}
        </div>
        {days.map((day, index) => {
          const key = helsinkiDateInput(day);
          const placed = layoutDay(items, day);
          return (
            <div
              key={key}
              className={`relative border-l border-slate-200 ${hoursClass} ${columnBackground(key, todayKey, selectedKey)}`}
            >
              {Array.from({ length: CALENDAR_HOURS - 1 }, (_, hour) => (
                <span
                  key={hour}
                  aria-hidden="true"
                  className="absolute inset-x-0 border-t border-slate-100"
                  style={{ top: hourTop(hour + 1) }}
                />
              ))}
              <span className="sr-only">
                {dayLabel(day, index)}:{' '}
                {placed.length === 0 ? 'ei merkintöjä' : `${placed.length} merkintää`}
              </span>
              {placed.map((item) => (
                <CalendarBlock
                  key={item.id}
                  item={item}
                  alignRight={index >= 5}
                  openUpwards={item.topPercent > OPEN_UPWARDS_FROM_PERCENT}
                  returnPath={returnPath}
                />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
