import {
  buildQueue,
  type RequestDetail,
  type SupervisorQueueItem,
} from '@/features/change-requests';
import { buildMatchRequest } from '@/features/assignment';
import { shiftsOn } from '@/features/cleaners';
import { rankCandidates, type WorkerData } from '@/features/matching';

export type DashboardRow = SupervisorQueueItem & { eligibleCount: number };

export type DashboardSummary = {
  open: number;
  shortNotice: number;
  noFit: number;
  shiftsToday: number;
};

export type Dashboard = { rows: DashboardRow[]; summary: DashboardSummary };

/**
 * The front page in one pure step: the queue in order, how many cleaners fit each request now,
 * and the summary numbers. Every request is ranked in memory, which is cheap at demo scale.
 */
export function buildDashboard(
  details: readonly RequestDetail[],
  workers: readonly WorkerData[],
  now: Date,
): Dashboard {
  const eligible = new Map(
    details.map((detail) => [
      detail.id,
      rankCandidates(buildMatchRequest(detail, now), workers).eligible.length,
    ]),
  );
  const queue = buildQueue(
    details.map((detail) => ({
      id: detail.id,
      status: detail.status,
      kind: detail.kind,
      customerName: detail.customerName,
      siteName: detail.site.name,
      bookingRange: detail.booking.range,
      requestedStart: detail.requestedStart,
      requestedDurationMinutes: detail.requestedDurationMinutes,
      requestedTasks: detail.requestedTasks,
      createdAt: detail.createdAt,
    })),
    now,
  );
  const rows = queue.map((item) => ({ ...item, eligibleCount: eligible.get(item.id) ?? 0 }));
  return {
    rows,
    summary: {
      open: rows.length,
      shortNotice: rows.filter((row) => row.urgency !== 'advance').length,
      // A skip needs no cleaner, so it never counts as "nobody fits".
      noFit: rows.filter(
        (row) => row.status === 'new' && row.kind !== 'skip' && row.eligibleCount === 0,
      ).length,
      shiftsToday: shiftsOn(workers, now).length,
    },
  };
}
