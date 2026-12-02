import type { Qualification } from './types';

// Hygieniapassi is usually the customer's own requirement for kitchen work rather than a legal
// one (see docs/qualifications.md), so the label says so.
export const QUALIFICATION_LABELS: Readonly<Record<Qualification, string>> = {
  hygieniapassi: 'hygieniapassi (asiakkaan vaatimus)',
  turvallisuusselvitys: 'turvallisuusselvitys',
  tyoturvallisuuskortti: 'työturvallisuuskortti',
  rokotussuoja_48: 'rokotussuoja (tartuntatautilaki 48 §)',
};

/** Short names for tags in tables; the detail goes in a hover hint (QUALIFICATION_HINTS). */
export const QUALIFICATION_SHORT_LABELS: Readonly<Record<Qualification, string>> = {
  hygieniapassi: 'hygieniapassi',
  turvallisuusselvitys: 'turvallisuusselvitys',
  tyoturvallisuuskortti: 'työturvallisuuskortti',
  rokotussuoja_48: 'rokotussuoja',
};

export const QUALIFICATION_HINTS: Readonly<Record<Qualification, string | null>> = {
  hygieniapassi: 'asiakkaan vaatimus',
  turvallisuusselvitys: null,
  tyoturvallisuuskortti: null,
  rokotussuoja_48: 'tartuntatautilaki 48 §',
};

export function missingQualifications(
  required: readonly Qualification[],
  held: readonly Qualification[],
): Qualification[] {
  return required.filter((qualification) => !held.includes(qualification));
}
