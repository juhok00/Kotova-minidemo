import type { TimeRange, WorkerData, WorkerShift } from '@/features/matching';
import { helsinkiDateInput, isoWeekRangeInHelsinki } from '@/shared/time';

const MINUTE_MS = 60_000;

export type ShiftOfDay = WorkerShift & { workerId: string; workerName: string };

export type CleanerOverview = {
  id: string;
  name: string;
  skills: WorkerData['skills'];
  qualifications: WorkerData['qualifications'];
  contractMinutesPerWeek: number;
  /** Active shift minutes inside the ISO week (Helsinki) of `now`, clipped to the week. */
  weekMinutes: number;
  overContract: boolean;
  zeroHour: boolean;
  today: WorkerShift[];
};

function overlapMinutes(range: TimeRange, window: TimeRange): number {
  const start = Math.max(range.start.getTime(), window.start.getTime());
  const end = Math.min(range.end.getTime(), window.end.getTime());
  return end > start ? (end - start) / MINUTE_MS : 0;
}

function startsOn(shift: WorkerShift, day: Date): boolean {
  return helsinkiDateInput(shift.range.start) === helsinkiDateInput(day);
}

const byStart = (a: WorkerShift, b: WorkerShift) =>
  a.range.start.getTime() - b.range.start.getTime();

/**
 * One cleaner's week at a glance. `WorkerData.shifts` holds active shifts only, so cancelled
 * ones never count.
 */
export function cleanerOverview(worker: WorkerData, now: Date): CleanerOverview {
  const week = isoWeekRangeInHelsinki(now);
  const weekMinutes = worker.shifts.reduce(
    (sum, shift) => sum + overlapMinutes(shift.range, week),
    0,
  );
  const contract = worker.contractMinutesPerWeek;
  return {
    id: worker.id,
    name: worker.name,
    skills: worker.skills,
    qualifications: worker.qualifications,
    contractMinutesPerWeek: contract,
    weekMinutes,
    overContract: contract > 0 && weekMinutes > contract,
    zeroHour: contract === 0,
    today: worker.shifts.filter((shift) => startsOn(shift, now)).sort(byStart),
  };
}

/** Every active shift starting on the Helsinki day of `day`, with its cleaner, by start time. */
export function shiftsOn(workers: readonly WorkerData[], day: Date): ShiftOfDay[] {
  return workers
    .flatMap((worker) =>
      worker.shifts
        .filter((shift) => startsOn(shift, day))
        .map((shift) => ({ ...shift, workerId: worker.id, workerName: worker.name })),
    )
    .sort((a, b) => byStart(a, b) || a.workerName.localeCompare(b.workerName, 'fi'));
}
