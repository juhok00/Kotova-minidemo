// Shared builders for the matching tests. Instants are written with an explicit Helsinki offset
// (+02:00 in winter, +03:00 in summer) so the tests do not depend on the time helpers under test.
import type { MatchRequest, TimeRange, WorkerData, WorkerShift } from '../index';

export const at = (iso: string): Date => new Date(iso);

export const range = (startIso: string, endIso: string): TimeRange => ({
  start: at(startIso),
  end: at(endIso),
});

/** Every weekday 00:00 to 24:00, so availability never gets in the way unless a test wants it. */
export const ALWAYS_AVAILABLE = [1, 2, 3, 4, 5, 6, 7].map((isoWeekday) => ({
  isoWeekday,
  startLocal: '00:00',
  endLocal: '24:00',
}));

export function worker(overrides: Partial<WorkerData> & { id: string }): WorkerData {
  return {
    name: overrides.id,
    skills: ['perus', 'ikkunat', 'lattiat', 'keittio', 'desinfiointi'],
    qualifications: [],
    contractMinutesPerWeek: 2250,
    availability: ALWAYS_AVAILABLE,
    reserveSlots: [],
    absences: [],
    shifts: [],
    ...overrides,
  };
}

export function shift(
  bookingId: string,
  startIso: string,
  endIso: string,
  area = 'Keskusta',
  siteId = `site-${bookingId}`,
): WorkerShift {
  return { bookingId, siteId, area, range: range(startIso, endIso) };
}

/** Wednesday 2026-12-02 10:00 to 13:00 Helsinki (winter time), at site S1 in Keskusta. */
export function request(overrides: Partial<MatchRequest> = {}): MatchRequest {
  return {
    bookingId: 'booking-1',
    site: { id: 'S1', area: 'Keskusta', requiredQualifications: [] },
    range: range('2026-12-02T10:00:00+02:00', '2026-12-02T13:00:00+02:00'),
    tasks: ['perussiivous'],
    currentWorkerId: null,
    urgency: 'advance',
    now: at('2026-11-25T08:00:00+02:00'),
    ...overrides,
  };
}
