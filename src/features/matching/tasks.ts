import type { Skill, Task } from './types';

/** Which skill each task needs. */
export const TASK_SKILLS: Readonly<Record<Task, Skill>> = {
  perussiivous: 'perus',
  ikkunanpesu: 'ikkunat',
  lattianhoito: 'lattiat',
  keittiosiivous: 'keittio',
  tehodesinfiointi: 'desinfiointi',
};

/** Finnish task names for the UI. */
export const TASK_LABELS: Readonly<Record<Task, string>> = {
  perussiivous: 'Perussiivous',
  ikkunanpesu: 'Ikkunanpesu',
  lattianhoito: 'Lattianhoito',
  keittiosiivous: 'Keittiösiivous',
  tehodesinfiointi: 'Tehodesinfiointi',
};

export const SKILL_LABELS: Readonly<Record<Skill, string>> = {
  perus: 'perussiivous',
  ikkunat: 'ikkunat',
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
