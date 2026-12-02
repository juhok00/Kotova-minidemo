import { formatHours, TASK_LABELS, type Task, type TimeRange } from '@/features/matching';
import { formatHelsinkiDateTime } from '@/shared/time';

const MINUTE_MS = 60_000;

/** For example '3 h' or '2,5 h'. */
export function formatDuration(minutes: number): string {
  return `${formatHours(minutes)} h`;
}

/** For example 'ti 8.12.2026 klo 9.00, kesto 3 h'. No dash range, by the project writing rule. */
export function formatBookingTime(range: TimeRange): string {
  const minutes = (range.end.getTime() - range.start.getTime()) / MINUTE_MS;
  return `${formatHelsinkiDateTime(range.start)}, kesto ${formatDuration(minutes)}`;
}

/** Finnish task names in the given order, for example 'Keittiösiivous, Perussiivous'. */
export function formatTasks(tasks: readonly Task[]): string {
  return tasks.map((task) => TASK_LABELS[task]).join(', ');
}
