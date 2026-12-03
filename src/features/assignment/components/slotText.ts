import { formatHelsinkiDate, formatTimeRange } from '@/features/bookings';
import type { TimeRange } from '@/features/matching';

/** "ti 15.12.2026, 9.00 - 12.00": the same date and time format as the request page. */
export function slotText(range: TimeRange): string {
  return `${formatHelsinkiDate(range.start)}, ${formatTimeRange(range)}`;
}
