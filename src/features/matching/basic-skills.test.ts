// Plan 012: home tasks and window washing need only the basic skill (AC11).
import { describe, expect, it } from 'vitest';
import {
  SKILLS,
  TASK_SKILLS,
  TASKS,
  rankCandidates,
  requiredSkillsForTasks,
  type Task,
} from './index';
import { request, worker } from './__tests__/fixtures';

const HOME_TASKS: Task[] = [
  'perussiivous',
  'kylpyhuone_sauna',
  'uuni_jaakaappi',
  'kaappien_sisapinnat',
  'ikkunanpesu',
];

describe('AC11: task to skill mapping', () => {
  it('AC11: every task maps to the skill the plan gives', () => {
    expect({ ...TASK_SKILLS }).toEqual({
      perussiivous: 'perus',
      kylpyhuone_sauna: 'perus',
      uuni_jaakaappi: 'perus',
      kaappien_sisapinnat: 'perus',
      ikkunanpesu: 'perus',
      lattianhoito: 'lattiat',
      keittiosiivous: 'keittio',
      tehodesinfiointi: 'desinfiointi',
    });
    expect([...TASKS].sort()).toEqual(Object.keys(TASK_SKILLS).sort());
  });

  it('AC11: a home request with every home task and window washing needs only perus', () => {
    expect(requiredSkillsForTasks(HOME_TASKS)).toEqual(['perus']);

    const basicOnly = worker({ id: 'basic', skills: ['perus'] });
    const result = rankCandidates(request({ tasks: HOME_TASKS }), [basicOnly]);
    expect(result.eligible.map((c) => c.workerId)).toEqual(['basic']);
  });

  it('AC11: the removed skills are gone from the skill list', () => {
    expect([...SKILLS].sort()).toEqual(['desinfiointi', 'keittio', 'lattiat', 'perus']);
  });
});
