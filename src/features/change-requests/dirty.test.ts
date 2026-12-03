// Unsaved-changes check behind "Takaisin" (plan 014, AC3).
import { describe, expect, it } from 'vitest';
import { isDirty } from './dirty';

const INITIAL = {
  kind: 'move',
  start: '2026-12-02T10:00',
  duration: '180',
  tasks: ['perussiivous', 'ikkunat'],
};

describe('isDirty', () => {
  it('AC3: equal values are not dirty', () => {
    expect(isDirty(INITIAL, { ...INITIAL, tasks: [...INITIAL.tasks] })).toBe(false);
  });

  it('AC3: the same tasks ticked in another order are not dirty', () => {
    expect(isDirty(INITIAL, { ...INITIAL, tasks: ['ikkunat', 'perussiivous'] })).toBe(false);
  });

  it('AC3: one changed text field is dirty', () => {
    expect(isDirty(INITIAL, { ...INITIAL, duration: '240' })).toBe(true);
    expect(isDirty(INITIAL, { ...INITIAL, start: '2026-12-02T11:00' })).toBe(true);
  });

  it('AC3: one task added, removed or swapped is dirty', () => {
    expect(isDirty(INITIAL, { ...INITIAL, tasks: [...INITIAL.tasks, 'keittio'] })).toBe(true);
    expect(isDirty(INITIAL, { ...INITIAL, tasks: ['perussiivous'] })).toBe(true);
    expect(isDirty(INITIAL, { ...INITIAL, tasks: ['perussiivous', 'keittio'] })).toBe(true);
  });

  it('AC3: a field present on only one side is dirty', () => {
    expect(isDirty(INITIAL, { ...INITIAL, note: 'Avain ovella' })).toBe(true);
  });
});
