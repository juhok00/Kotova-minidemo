// The regular cleaner's own free slots (plan 013, AC1).
import { describe, expect, it } from 'vitest';
import { findAlternativeSlots, findWorkerSlots, type AlternativeSlot } from './index';
import { at, range, request, worker } from './__tests__/fixtures';

// Default request: Wed 2026-12-02 10:00 to 13:00 Helsinki (UTC+2), 3 h, now 2026-11-25 08:00.
const THREE_HOURS = 3 * 3_600_000;
const iso = (local: string) => at(local).toISOString();
const starts = (slots: AlternativeSlot[]) => slots.map((s) => s.start.toISOString());

/** Absent on Wednesday 2026-12-02 from 08:00 to 11:00 Helsinki. */
const absentWednesdayMorning = [
  { range: range('2026-12-02T08:00:00+02:00', '2026-12-02T11:00:00+02:00'), reason: 'loma' },
];

describe('findWorkerSlots', () => {
  it('AC1: returns the 3 nearest slots for that worker, earlier first on a tie, same duration', () => {
    const slots = findWorkerSlots(request(), [worker({ id: 'r' })], 'r');
    expect(starts(slots)).toEqual([
      iso('2026-12-02T09:30:00+02:00'),
      iso('2026-12-02T10:30:00+02:00'),
      iso('2026-12-02T09:00:00+02:00'),
    ]);
    for (const slot of slots) {
      expect(slot.bestWorkerId).toBe('r');
      expect(slot.end.getTime() - slot.start.getTime()).toBe(THREE_HOURS);
    }
    // The requested start itself is never offered.
    expect(starts(slots)).not.toContain(iso('2026-12-02T10:00:00+02:00'));
  });

  it('AC1: skips slots where that worker is absent even when another cleaner fits there', () => {
    const regular = worker({ id: 'r', absences: absentWednesdayMorning });
    const other = worker({ id: 'o' });
    const workers = [other, regular];

    const slots = findWorkerSlots(request(), workers, 'r');
    expect(starts(slots)).toEqual([
      iso('2026-12-02T11:00:00+02:00'),
      iso('2026-12-02T11:30:00+02:00'),
      iso('2026-12-02T12:00:00+02:00'),
    ]);
    expect(slots.every((slot) => slot.bestWorkerId === 'r')).toBe(true);

    // The general search still offers the nearer slots, with the other cleaner.
    const general = findAlternativeSlots(request(), workers);
    expect(starts(general)[0]).toBe(iso('2026-12-02T09:30:00+02:00'));
    expect(general[0].bestWorkerId).toBe('o');
  });

  it('AC1: no slot starts before now + 2 h', () => {
    const slots = findWorkerSlots(
      request({ now: at('2026-12-02T08:31:00+02:00') }),
      [worker({ id: 'r' })],
      'r',
    );
    expect(starts(slots)).toEqual([
      iso('2026-12-02T11:00:00+02:00'),
      iso('2026-12-02T11:30:00+02:00'),
      iso('2026-12-02T12:00:00+02:00'),
    ]);
  });

  it('AC1: is empty when the worker is not in the list', () => {
    expect(findWorkerSlots(request(), [worker({ id: 'o' })], 'r')).toEqual([]);
    expect(findWorkerSlots(request(), [], 'r')).toEqual([]);
  });

  it('AC1: is empty when the worker fits nowhere, even if another cleaner does', () => {
    const unskilled = worker({ id: 'r', skills: [] });
    expect(findWorkerSlots(request(), [worker({ id: 'o' }), unskilled], 'r')).toEqual([]);
  });
});
