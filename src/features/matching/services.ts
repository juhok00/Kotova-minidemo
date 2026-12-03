import { RECURRENCES, SERVICES, type Recurrence, type Service, type SiteKind } from './types';

export const SERVICE_LABELS: Readonly<Record<Service, string>> = {
  kotisiivous: 'Kotisiivous',
  kertasiivous: 'Kertasiivous',
  muuttosiivous: 'Muuttosiivous',
  ikkunanpesu: 'Ikkunanpesu',
  toimitilasiivous: 'Toimitilasiivous',
};

// "Every 4 weeks" is called monthly in the UI, with the real rule in brackets, so nobody expects
// the same date every month.
export const RECURRENCE_LABELS: Readonly<Record<Recurrence, string>> = {
  weekly: 'viikoittain',
  biweekly: 'joka toinen viikko',
  every_4_weeks: 'kuukausittain (4 viikon välein)',
};

/** "Every Monday" and so on, by ISO weekday (1 = Monday). */
const WEEKDAY_ADVERBS = [
  'maanantaisin',
  'tiistaisin',
  'keskiviikkoisin',
  'torstaisin',
  'perjantaisin',
  'lauantaisin',
  'sunnuntaisin',
] as const;

/** When a regular visit happens: its recurrence, ISO weekday and Helsinki start time. */
export type RegularSchedule = {
  recurrence: Recurrence;
  /** 1 = Monday, 7 = Sunday. */
  isoWeekday: number;
  /** 'HH:mm' or 'HH:mm:ss', Helsinki wall clock. */
  startLocal: string;
};

/** '09:00:00' gives '9.00', the Finnish clock format used everywhere in the UI. */
function clockText(startLocal: string): string {
  const [hours, minutes] = startLocal.split(':');
  return `${Number(hours)}.${minutes}`;
}

/** "joka toinen viikko, tiistaisin klo 9.00" */
export function regularScheduleText(schedule: RegularSchedule): string {
  const weekday = WEEKDAY_ADVERBS[schedule.isoWeekday - 1] ?? '';
  return `${RECURRENCE_LABELS[schedule.recurrence]}, ${weekday} klo ${clockText(schedule.startLocal)}`;
}

/**
 * The service of a booking as shown to people: "Kertasiivous", or for a regular visit
 * "Kotisiivous (vakiokäynti): joka toinen viikko, tiistaisin klo 9.00".
 */
export function serviceLabel(service: Service, schedule: RegularSchedule | null): string {
  if (!schedule) return SERVICE_LABELS[service];
  return `${SERVICE_LABELS[service]} (vakiokäynti): ${regularScheduleText(schedule)}`;
}

// Readers for database values. The database checks these columns, so the fallbacks only guard
// against a value added there and not yet here.

export function parseService(value: string): Service {
  return (SERVICES as readonly string[]).includes(value) ? (value as Service) : 'toimitilasiivous';
}

export function parseSiteKind(value: string | null | undefined): SiteKind {
  return value === 'koti' ? 'koti' : 'toimitila';
}

/** A regular visit's schedule from database columns, or null when the recurrence is unknown. */
export function parseSchedule(
  row: { recurrence: string; iso_weekday: number; start_local: string } | null | undefined,
): RegularSchedule | null {
  if (!row || !(RECURRENCES as readonly string[]).includes(row.recurrence)) return null;
  return {
    recurrence: row.recurrence as Recurrence,
    isoWeekday: row.iso_weekday,
    startLocal: row.start_local,
  };
}
