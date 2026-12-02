import { helsinkiDateInput } from '@/shared/time';
import { CALENDAR_HOURS, layoutDay, type CalendarItem } from '../layout';
import { CalendarBlock } from './CalendarBlock';

const WEEKDAYS = ['ma', 'ti', 'ke', 'to', 'pe', 'la', 'su'] as const;
const HOUR_HEIGHT_PX = 44;

function dayLabel(day: Date, index: number): string {
  const [, month, date] = helsinkiDateInput(day).split('-').map(Number);
  return `${WEEKDAYS[index]} ${date}.${month}.`;
}

/** Hourly week view, 07:00 to 22:00, one column per day. Shared by both calendars. */
export function WeekGrid({
  days,
  items,
  today,
  selectedDay,
}: {
  days: readonly Date[];
  items: readonly CalendarItem[];
  today: Date;
  selectedDay?: Date;
}) {
  const todayKey = helsinkiDateInput(today);
  const selectedKey = selectedDay ? helsinkiDateInput(selectedDay) : null;
  const height = CALENDAR_HOURS * HOUR_HEIGHT_PX;
  return (
    <div className="overflow-x-auto pb-40">
      <div className="grid min-w-[56rem] grid-cols-[3rem_repeat(7,minmax(0,1fr))] rounded-lg border border-slate-200 bg-white">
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
        <div className="relative" style={{ height }} aria-hidden="true">
          {Array.from({ length: CALENDAR_HOURS }, (_, hour) => (
            <span
              key={hour}
              className="absolute right-1 -translate-y-1/2 text-[11px] text-slate-400"
              style={{ top: hour * HOUR_HEIGHT_PX }}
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
              className={`relative border-l border-slate-200 ${key === selectedKey ? 'bg-sky-50/60' : ''} ${key === todayKey ? 'bg-sky-50/40' : ''}`}
              style={{ height }}
            >
              {Array.from({ length: CALENDAR_HOURS - 1 }, (_, hour) => (
                <span
                  key={hour}
                  aria-hidden="true"
                  className="absolute inset-x-0 border-t border-slate-100"
                  style={{ top: (hour + 1) * HOUR_HEIGHT_PX }}
                />
              ))}
              <span className="sr-only">
                {dayLabel(day, index)}:{' '}
                {placed.length === 0 ? 'ei merkintöjä' : `${placed.length} merkintää`}
              </span>
              {placed.map((item) => (
                <CalendarBlock key={item.id} item={item} alignRight={index >= 5} />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
