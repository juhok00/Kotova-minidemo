import type { RequestDetail } from '@/features/change-requests';
import {
  QUALIFICATIONS,
  SKILLS,
  computeUrgency,
  resolveRequestedRange,
  resolveRequestedTasks,
  type MatchRequest,
  type Qualification,
  type Skill,
  type WorkerData,
} from '@/features/matching';
import { parseTstzRange } from '@/shared/supabase/ranges';

/** A worker as the nested select in queries.ts returns it. */
export type WorkerRow = {
  id: string;
  name: string;
  skills: string[];
  qualifications: string[];
  contract_minutes_per_week: number;
  worker_availability: { iso_weekday: number; start_local: string; end_local: string }[];
  reserve_slots: { during: unknown }[];
  absences: { during: unknown; reason: string }[];
  shifts: {
    booking_id: string;
    during: unknown;
    status: string;
    booking: { site_id: string; site: { area: string; name?: string } | null } | null;
  }[];
};

function isSkill(value: string): value is Skill {
  return (SKILLS as readonly string[]).includes(value);
}

function isQualification(value: string): value is Qualification {
  return (QUALIFICATIONS as readonly string[]).includes(value);
}

function range(value: unknown) {
  return parseTstzRange(String(value));
}

/**
 * Maps a database row to the matching domain's input. Cancelled shifts are left out (they no
 * longer block anyone); past shifts stay, because they count as site familiarity.
 */
export function toWorkerData(row: WorkerRow): WorkerData {
  return {
    id: row.id,
    name: row.name,
    skills: row.skills.filter(isSkill),
    qualifications: row.qualifications.filter(isQualification),
    contractMinutesPerWeek: row.contract_minutes_per_week,
    availability: row.worker_availability.map((window) => ({
      isoWeekday: window.iso_weekday,
      startLocal: window.start_local,
      endLocal: window.end_local,
    })),
    reserveSlots: row.reserve_slots.map((slot) => range(slot.during)),
    absences: row.absences.map((absence) => ({
      range: range(absence.during),
      reason: absence.reason,
    })),
    shifts: row.shifts
      .filter((shift) => shift.status === 'active' && shift.booking !== null)
      .map((shift) => ({
        bookingId: shift.booking_id,
        siteId: shift.booking?.site_id ?? '',
        area: shift.booking?.site?.area ?? '',
        ...(shift.booking?.site?.name ? { siteName: shift.booking.site.name } : {}),
        range: range(shift.during),
      })),
  };
}

/**
 * The booking as it would be after the change. The new range follows the same rule as the
 * assign_shift RPC, so what the supervisor sees ranked is what gets saved.
 */
export function buildMatchRequest(detail: RequestDetail, now: Date): MatchRequest {
  const booking = { range: detail.booking.range, tasks: detail.booking.tasks };
  return {
    bookingId: detail.booking.id,
    site: {
      id: detail.site.id,
      area: detail.site.area,
      requiredQualifications: detail.site.requiredQualifications,
    },
    range: resolveRequestedRange(booking, detail),
    tasks: resolveRequestedTasks(booking, detail),
    currentWorkerId: detail.currentWorker?.id ?? null,
    regularCleaner: detail.regularCleaner
      ? { workerId: detail.regularCleaner.workerId, recurrence: detail.regularCleaner.recurrence }
      : null,
    urgency: computeUrgency(detail.booking.range.start, detail.requestedStart, now),
    now,
  };
}
