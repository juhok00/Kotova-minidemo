import { getMatchingWorkers } from '@/features/assignment';
import { getOpenRequestDetails } from '@/features/change-requests';
import { buildDashboard, type Dashboard } from './dashboard';
import { shiftsOn, type ShiftOfDay } from '@/features/cleaners';

/**
 * Everything the front page shows, computed at `now`. `day` picks the Helsinki day of the shift
 * list (today by default); the summary numbers always describe today.
 */
export async function getDashboard(
  now: Date,
  day: Date = now,
): Promise<Dashboard & { dayShifts: ShiftOfDay[] }> {
  const [details, workers] = await Promise.all([getOpenRequestDetails(), getMatchingWorkers()]);
  return { ...buildDashboard(details, workers, now), dayShifts: shiftsOn(workers, day) };
}
