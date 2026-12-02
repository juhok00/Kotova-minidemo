import { helsinkiLocal, isoWeekdayInHelsinki } from '@/shared/time';

import { checkHours, weekMinutesBefore } from './hours';
import { missingQualifications } from './qualifications';
import { MINUTE_MS, rangeContains, rangeMinutes, rangesOverlap } from './ranges';
import { missingSkills } from './tasks';
import type {
  MatchRequest,
  Qualification,
  Skill,
  TimeRange,
  ViolationCode,
  WorkerData,
  WorkerShift,
} from './types';

/** Required gap between two shifts at sites in different areas. */
export const TRAVEL_BUFFER_MINUTES = 30;

/**
 * Violations a supervisor may override with a reason: things a cleaner can agree to (extra
 * hours, a tight travel gap, working outside their usual hours). Missing skills or
 * qualifications, an absence and a double booking are never overridable.
 */
export const OVERRIDABLE_CODES: ReadonlySet<ViolationCode> = new Set([
  'unavailable',
  'travel_buffer',
  'over_contract',
  'over_weekly_cap',
]);

export type ViolationDetail =
  | { code: 'unavailable' }
  | { code: 'absent'; reason: string }
  | { code: 'overlap'; shift: WorkerShift }
  | { code: 'travel_buffer'; shift: WorkerShift; side: 'before' | 'after'; gapMinutes: number }
  | { code: 'missing_skill'; skills: Skill[] }
  | { code: 'missing_qualification'; qualifications: Qualification[] }
  | { code: 'over_weekly_cap'; totalMinutes: number }
  | { code: 'over_contract'; totalMinutes: number; contractMinutes: number };

export type WorkerEvaluation = {
  worker: WorkerData;
  violations: ViolationDetail[];
  inReserve: boolean;
  weekMinutesBefore: number;
  weekMinutesTotal: number;
  pastVisits: number;
  isCurrent: boolean;
};

/** Inside one weekly availability window on the Helsinki weekday of the start. */
function insideWeeklyAvailability(worker: WorkerData, range: TimeRange): boolean {
  const weekday = isoWeekdayInHelsinki(range.start);
  return worker.availability.some(
    (window) =>
      window.isoWeekday === weekday &&
      rangeContains(
        {
          start: helsinkiLocal(range.start, window.startLocal),
          end: helsinkiLocal(range.start, window.endLocal),
        },
        range,
      ),
  );
}

/** The other-area shift with the smallest gap under the travel buffer, if any. */
function tightestTravelGap(
  shifts: readonly WorkerShift[],
  request: MatchRequest,
): Extract<ViolationDetail, { code: 'travel_buffer' }> | null {
  let tightest: Extract<ViolationDetail, { code: 'travel_buffer' }> | null = null;
  for (const shift of shifts) {
    if (shift.area === request.site.area || rangesOverlap(shift.range, request.range)) continue;
    const side = shift.range.end.getTime() <= request.range.start.getTime() ? 'before' : 'after';
    const gapMs =
      side === 'before'
        ? request.range.start.getTime() - shift.range.end.getTime()
        : shift.range.start.getTime() - request.range.end.getTime();
    const gapMinutes = gapMs / MINUTE_MS;
    if (gapMinutes < TRAVEL_BUFFER_MINUTES && (!tightest || gapMinutes < tightest.gapMinutes)) {
      tightest = { code: 'travel_buffer', shift, side, gapMinutes };
    }
  }
  return tightest;
}

function earliestOverlap(shifts: readonly WorkerShift[], range: TimeRange): WorkerShift | null {
  const overlapping = shifts
    .filter((shift) => rangesOverlap(shift.range, range))
    .sort((a, b) => a.range.start.getTime() - b.range.start.getTime());
  return overlapping[0] ?? null;
}

/** Checks one cleaner against every hard constraint and gathers what scoring needs. */
export function evaluateWorker(request: MatchRequest, worker: WorkerData): WorkerEvaluation {
  const { range } = request;
  // The booking's current shift is cancelled by assign_shift, so it never blocks anyone.
  const otherShifts = worker.shifts.filter((shift) => shift.bookingId !== request.bookingId);
  const inReserve = worker.reserveSlots.some((slot) => rangeContains(slot, range));
  const before = weekMinutesBefore(request, worker);
  const total = before + rangeMinutes(range);
  const violations: ViolationDetail[] = [];

  if (!inReserve && !insideWeeklyAvailability(worker, range)) {
    violations.push({ code: 'unavailable' });
  }
  const absence = worker.absences.find((item) => rangesOverlap(item.range, range));
  if (absence) violations.push({ code: 'absent', reason: absence.reason });

  const overlapping = earliestOverlap(otherShifts, range);
  if (overlapping) violations.push({ code: 'overlap', shift: overlapping });
  const travel = tightestTravelGap(otherShifts, request);
  if (travel) violations.push(travel);

  const skills = missingSkills(request.tasks, worker.skills);
  if (skills.length > 0) violations.push({ code: 'missing_skill', skills });
  const qualifications = missingQualifications(
    request.site.requiredQualifications,
    worker.qualifications,
  );
  if (qualifications.length > 0) {
    violations.push({ code: 'missing_qualification', qualifications });
  }

  const hours = checkHours(total, worker.contractMinutesPerWeek, inReserve);
  if (hours.overWeeklyCap) violations.push({ code: 'over_weekly_cap', totalMinutes: total });
  if (hours.overContract) {
    violations.push({
      code: 'over_contract',
      totalMinutes: total,
      contractMinutes: worker.contractMinutesPerWeek,
    });
  }

  const pastVisits = worker.shifts.filter(
    (shift) =>
      shift.siteId === request.site.id && shift.range.end.getTime() <= request.now.getTime(),
  ).length;

  return {
    worker,
    violations,
    inReserve,
    weekMinutesBefore: before,
    weekMinutesTotal: total,
    pastVisits,
    isCurrent: worker.id === request.currentWorkerId,
  };
}
