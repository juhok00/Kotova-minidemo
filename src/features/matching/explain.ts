import { formatHelsinkiClock } from '@/shared/time';

import { TRAVEL_BUFFER_MINUTES, type ViolationDetail, type WorkerEvaluation } from './constraints';
import { HARD_WEEKLY_CAP_MINUTES } from './hours';
import { QUALIFICATION_LABELS } from './qualifications';
import { SKILL_LABELS } from './tasks';

/** Minutes as Finnish hours with at most one decimal: 90 gives '1,5', 1320 gives '22'. */
export function formatHours(minutes: number): string {
  const rounded = Math.round((minutes / 60) * 10) / 10;
  return String(rounded).replace('.', ',');
}

function hoursOf(totalMinutes: number, limitMinutes: number): string {
  return `${formatHours(totalMinutes)}/${formatHours(limitMinutes)} h`;
}

export function violationText(violation: ViolationDetail): string {
  switch (violation.code) {
    case 'unavailable':
      return 'Ei työaikaa tähän aikaan eikä reserviä';
    case 'absent':
      return violation.reason.trim() ? `Poissa: ${violation.reason.trim()}` : 'Poissa';
    case 'overlap':
      return (
        `Päällekkäinen vuoro klo ${formatHelsinkiClock(violation.shift.range.start)} alkaen ` +
        `(${violation.shift.area})`
      );
    case 'travel_buffer': {
      const { shift, side, gapMinutes } = violation;
      const neighbour =
        side === 'after'
          ? `seuraava vuoro alkaa klo ${formatHelsinkiClock(shift.range.start)}`
          : `edellinen vuoro päättyy klo ${formatHelsinkiClock(shift.range.end)}`;
      return (
        `Siirtymäaika liian lyhyt: ${neighbour} (${shift.area}), ` +
        `väliä ${Math.round(gapMinutes)} min, vaaditaan ${TRAVEL_BUFFER_MINUTES} min`
      );
    }
    case 'missing_skill':
      return `Puuttuu taito: ${violation.skills.map((skill) => SKILL_LABELS[skill]).join(', ')}`;
    case 'missing_qualification':
      return `Puuttuu pätevyys: ${violation.qualifications
        .map((qualification) => QUALIFICATION_LABELS[qualification])
        .join(', ')}`;
    case 'over_weekly_cap':
      return `Ylittää 48 h viikkorajan (${hoursOf(violation.totalMinutes, HARD_WEEKLY_CAP_MINUTES)})`;
    case 'over_contract':
      if (violation.contractMinutes === 0) {
        return 'Nollatuntisopimus: vaatii suostumuksen (reservi tai ohitus perusteluineen)';
      }
      return (
        `Ylittää sopimustunnit ` +
        `${formatHours(violation.totalMinutes - violation.contractMinutes)} h:lla, ` +
        `ei suostumusta (${hoursOf(violation.totalMinutes, violation.contractMinutes)})`
      );
  }
}

/** The positive and informative lines shown for every candidate, in a fixed order. */
export function candidateLines(evaluation: WorkerEvaluation): string[] {
  const { worker, weekMinutesTotal } = evaluation;
  const lines: string[] = [];
  if (evaluation.isCurrent) lines.push('Nykyinen siivooja');
  if (evaluation.pastVisits === 1) lines.push('Kohde tuttu (1 aiempi käynti)');
  if (evaluation.pastVisits > 1) {
    lines.push(`Kohde tuttu (${evaluation.pastVisits} aiempaa käyntiä)`);
  }
  if (evaluation.inReserve) {
    lines.push(
      weekMinutesTotal > worker.contractMinutesPerWeek
        ? `Lisätyö, ilmoittautunut reserviin, ${hoursOf(weekMinutesTotal, worker.contractMinutesPerWeek)}`
        : 'Ilmoittautunut reserviin',
    );
  } else if (worker.contractMinutesPerWeek === 0) {
    lines.push(`Nollatuntisopimus, tällä viikolla ${formatHours(weekMinutesTotal)} h`);
  } else {
    lines.push(
      `Tunteja tällä viikolla ${hoursOf(weekMinutesTotal, worker.contractMinutesPerWeek)}`,
    );
  }
  return lines;
}
