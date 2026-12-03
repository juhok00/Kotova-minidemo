import type { SiteKind, Skill, Task } from './types';

/**
 * Which skill each task needs. Home tasks and window washing are basic cleaning that every
 * cleaner can do; only business kitchens, floor care and disinfection need a specialist skill.
 */
export const TASK_SKILLS: Readonly<Record<Task, Skill>> = {
  perussiivous: 'perus',
  ikkunanpesu: 'perus',
  lattianhoito: 'lattiat',
  keittiosiivous: 'keittio',
  tehodesinfiointi: 'desinfiointi',
  kylpyhuone_sauna: 'perus',
  uuni_jaakaappi: 'perus',
  kaappien_sisapinnat: 'perus',
};

/** Finnish task names for the UI. */
export const TASK_LABELS: Readonly<Record<Task, string>> = {
  perussiivous: 'Perussiivous',
  ikkunanpesu: 'Ikkunanpesu',
  lattianhoito: 'Lattianhoito',
  keittiosiivous: 'Keittiösiivous',
  tehodesinfiointi: 'Tehodesinfiointi',
  kylpyhuone_sauna: 'Kylpyhuone ja sauna',
  uuni_jaakaappi: 'Uuni ja jääkaappi',
  kaappien_sisapinnat: 'Kaappien sisäpinnat',
};

/**
 * The tasks each kind of site can order, in the order the customer form shows them. Must match
 * tasks_for_site_kind() in the database, which rejects anything else in a change request.
 */
export const TASKS_BY_SITE_KIND: Readonly<Record<SiteKind, readonly Task[]>> = {
  koti: [
    'perussiivous',
    'kylpyhuone_sauna',
    'uuni_jaakaappi',
    'ikkunanpesu',
    'kaappien_sisapinnat',
  ],
  toimitila: ['perussiivous', 'ikkunanpesu', 'lattianhoito', 'keittiosiivous', 'tehodesinfiointi'],
};

export function tasksForSiteKind(kind: SiteKind): readonly Task[] {
  return TASKS_BY_SITE_KIND[kind];
}

/** What a home's Perussiivous includes, shown in the customer form. */
export const PERUSSIIVOUS_INCLUDES = 'imurointi, pölyt, lattiat, kylpyhuone ja wc, keittiön pinnat';

export const SKILL_LABELS: Readonly<Record<Skill, string>> = {
  perus: 'perussiivous',
  lattiat: 'lattiat',
  keittio: 'keittiö',
  desinfiointi: 'desinfiointi',
};

/** The union of skills the tasks need, without duplicates, in task order. */
export function requiredSkillsForTasks(tasks: readonly Task[]): Skill[] {
  return [...new Set(tasks.map((task) => TASK_SKILLS[task]))];
}

export function missingSkills(tasks: readonly Task[], skills: readonly Skill[]): Skill[] {
  return requiredSkillsForTasks(tasks).filter((skill) => !skills.includes(skill));
}
