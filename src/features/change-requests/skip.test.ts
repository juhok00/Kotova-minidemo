// Skipping one regular visit in the change request form (plan 013, AC5).
import { describe, expect, it } from 'vitest';
import type { RegularSchedule, SiteKind, Task } from '@/features/matching';
import { parseChangeRequestForm } from './schemas';

const NOW = new Date('2026-12-02T10:00:00Z');
const WEEKLY: RegularSchedule = { recurrence: 'weekly', isoWeekday: 2, startLocal: '09:00' };

function booking(siteKind: SiteKind, schedule: RegularSchedule | null) {
  return {
    range: { start: new Date('2026-12-08T07:00:00Z'), end: new Date('2026-12-08T10:00:00Z') },
    tasks: ['perussiivous'] as Task[],
    siteKind,
    schedule,
  };
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.append(name, value);
  return data;
}

describe('parseChangeRequestForm: skip', () => {
  it('AC5: accepts a skip of a regular visit with an optional note and nothing else', () => {
    const withNote = parseChangeRequestForm(
      form({ kind: 'skip', note: '  Olemme matkoilla ', date: '2026-12-10', time: '10:00' }),
      booking('koti', WEEKLY),
      NOW,
    );
    expect(withNote).toEqual({
      ok: true,
      data: {
        kind: 'skip',
        requestedStart: null,
        requestedDurationMinutes: null,
        requestedTasks: null,
        customerNote: 'Olemme matkoilla',
      },
    });

    const withoutNote = parseChangeRequestForm(
      form({ kind: 'skip' }),
      booking('koti', WEEKLY),
      NOW,
    );
    expect(withoutNote).toMatchObject({ ok: true, data: { kind: 'skip', customerNote: '' } });
  });

  it('AC5: rejects a skip of a one-off home booking', () => {
    expect(parseChangeRequestForm(form({ kind: 'skip' }), booking('koti', null), NOW)).toEqual({
      ok: false,
      fieldErrors: { kind: 'Tätä varausta ei voi jättää väliin.' },
    });
  });

  it('AC5: rejects a skip of a business booking', () => {
    expect(parseChangeRequestForm(form({ kind: 'skip' }), booking('toimitila', null), NOW)).toEqual(
      { ok: false, fieldErrors: { kind: 'Tätä varausta ei voi jättää väliin.' } },
    );
  });
});
