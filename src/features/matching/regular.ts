import { RECURRENCE_LABELS } from './services';
import { RECURRENCES, type Recurrence } from './types';

/** The cleaner of a regular visit, as the supervisor queries load it. */
export type RegularVisitRef = {
  id: string;
  workerId: string;
  workerName: string;
  recurrence: Recurrence;
  /** 'YYYY-MM-DD', the date of the first visit. */
  startsOn: string;
};

export type RegularCleaner = { workerId: string; name: string; recurrence: Recurrence };

/**
 * A booking's regular cleaner: the cleaner of the booking's own regular visit; for a one-off
 * booking, the cleaner of the site's regular visit, because a household expects the same cleaner
 * for its extra cleanings too. With several site visits, the earliest `startsOn` (then the lowest
 * id) wins, so the choice never depends on query order.
 */
export function pickRegularCleaner(
  ownVisit: RegularVisitRef | null,
  siteVisits: readonly RegularVisitRef[],
): RegularCleaner | null {
  const visit =
    ownVisit ??
    [...siteVisits].sort(
      (a, b) => a.startsOn.localeCompare(b.startsOn) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )[0];
  if (!visit) return null;
  return { workerId: visit.workerId, name: visit.workerName, recurrence: visit.recurrence };
}

/** "Maija Korhonen, viikoittain" (a comma, because the monthly label has its own brackets). */
export function regularCleanerText(cleaner: RegularCleaner): string {
  return `${cleaner.name}, ${RECURRENCE_LABELS[cleaner.recurrence]}`;
}

/** The explanation line of the regular cleaner in the ranking. */
export function regularCleanerLine(recurrence: Recurrence, eligible: boolean): string {
  const line = `Vakiosiivooja: ${RECURRENCE_LABELS[recurrence]}`;
  return eligible ? `${line}, aina ensimmäisenä` : line;
}

/** A regular_visits row as the supervisor queries embed it. */
export type RegularVisitRow = {
  id: string;
  worker_id: string;
  recurrence: string;
  starts_on: string;
  worker: { name: string } | null;
};

/** Reads a database row; null when the recurrence is unknown. */
export function parseRegularVisit(row: RegularVisitRow | null | undefined): RegularVisitRef | null {
  if (!row || !(RECURRENCES as readonly string[]).includes(row.recurrence)) return null;
  return {
    id: row.id,
    workerId: row.worker_id,
    workerName: row.worker?.name ?? '',
    recurrence: row.recurrence as Recurrence,
    startsOn: row.starts_on,
  };
}

/** The regular cleaner from a booking's own visit row and its site's visit rows. */
export function regularCleanerFromRows(
  ownVisit: RegularVisitRow | null | undefined,
  siteVisits: readonly RegularVisitRow[] | null | undefined,
): RegularCleaner | null {
  return pickRegularCleaner(
    parseRegularVisit(ownVisit),
    (siteVisits ?? []).flatMap((row) => parseRegularVisit(row) ?? []),
  );
}

/** The columns the two functions above read, for a PostgREST embed of regular_visits. */
export const REGULAR_VISIT_COLUMNS = 'id, worker_id, recurrence, starts_on, worker:workers(name)';
