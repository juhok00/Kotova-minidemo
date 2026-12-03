// Same-area marking and order of the regular cleaner's proposed times (plan 014, AC1).
import { describe, expect, it } from 'vitest';
import { at, range, request, shift, worker } from '@/features/matching/__tests__/fixtures';
import { isNextToSameAreaShift, proposalOptions, type SlotOption } from './proposals';

// Slot: Wed 2026-12-02 10:00 to 13:00 Helsinki (UTC+2), at a site in Keskusta.
const SLOT = range('2026-12-02T10:00:00+02:00', '2026-12-02T13:00:00+02:00');
const REQ = request();

function nextTo(...shifts: ReturnType<typeof shift>[]) {
  return isNextToSameAreaShift(SLOT, worker({ id: 'r', shifts }), REQ);
}

describe('isNextToSameAreaShift', () => {
  it('AC1: a same-area shift ending 0 or 60 min before the slot marks it, 61 min does not', () => {
    expect(nextTo(shift('b2', '2026-12-02T08:00:00+02:00', '2026-12-02T10:00:00+02:00'))).toBe(
      true,
    );
    expect(nextTo(shift('b2', '2026-12-02T07:00:00+02:00', '2026-12-02T09:00:00+02:00'))).toBe(
      true,
    );
    expect(nextTo(shift('b2', '2026-12-02T07:00:00+02:00', '2026-12-02T08:59:00+02:00'))).toBe(
      false,
    );
  });

  it('AC1: a same-area shift starting 0 or 60 min after the slot marks it, 61 min does not', () => {
    expect(nextTo(shift('b2', '2026-12-02T13:00:00+02:00', '2026-12-02T15:00:00+02:00'))).toBe(
      true,
    );
    expect(nextTo(shift('b2', '2026-12-02T14:00:00+02:00', '2026-12-02T16:00:00+02:00'))).toBe(
      true,
    );
    expect(nextTo(shift('b2', '2026-12-02T14:01:00+02:00', '2026-12-02T16:00:00+02:00'))).toBe(
      false,
    );
  });

  it('AC1: an adjacent shift in another area does not mark the slot', () => {
    expect(
      nextTo(shift('b2', '2026-12-02T08:00:00+02:00', '2026-12-02T10:00:00+02:00', 'Itakeskus')),
    ).toBe(false);
    expect(
      nextTo(shift('b3', '2026-12-02T13:00:00+02:00', '2026-12-02T14:00:00+02:00', 'Espoo')),
    ).toBe(false);
  });

  it('AC1: a same-area shift on the previous Helsinki day does not mark the slot', () => {
    // Slot just after midnight; the shift starts the evening before and ends 15 min earlier.
    const earlySlot = range('2026-12-03T00:30:00+02:00', '2026-12-03T03:00:00+02:00');
    const regular = worker({
      id: 'r',
      shifts: [shift('b2', '2026-12-02T23:00:00+02:00', '2026-12-03T00:15:00+02:00')],
    });
    expect(isNextToSameAreaShift(earlySlot, regular, REQ)).toBe(false);
  });
});

const distance = (slot: SlotOption) =>
  Math.abs(slot.start.getTime() - at('2026-12-02T10:00:00+02:00').getTime());

function expectNearestFirst(slots: SlotOption[]) {
  for (let i = 1; i < slots.length; i++) {
    expect(distance(slots[i])).toBeGreaterThanOrEqual(distance(slots[i - 1]));
  }
}

describe('proposalOptions same-area order', () => {
  const regularRequest = request({ regularCleaner: { workerId: 'r', recurrence: 'weekly' } });

  it('AC1: marked regular-cleaner slots come first; each group stays nearest first', () => {
    // A visit in the same area 14:00 to 15:00: only a slot ending 13:00 to 14:00 is next to it.
    const regular = worker({
      id: 'r',
      shifts: [shift('b2', '2026-12-02T14:00:00+02:00', '2026-12-02T15:00:00+02:00')],
    });
    const { regular: slots } = proposalOptions(regularRequest, [regular]);

    const marked = slots.filter((slot) => slot.sameArea);
    const unmarked = slots.filter((slot) => !slot.sameArea);
    expect(marked.length).toBeGreaterThan(0);
    expect(unmarked.length).toBeGreaterThan(0);
    expect(slots).toEqual([...marked, ...unmarked]);
    // Nearest first would be 9.30, 10.30, 9.00; 10.30 (to 13.30) is next to the visit and moves up.
    expect(slots.map((slot) => [slot.start.toISOString(), slot.sameArea])).toEqual([
      [at('2026-12-02T10:30:00+02:00').toISOString(), true],
      [at('2026-12-02T09:30:00+02:00').toISOString(), false],
      [at('2026-12-02T09:00:00+02:00').toISOString(), false],
    ]);
    for (const slot of marked) {
      expect(slot.end.getTime()).toBeGreaterThanOrEqual(at('2026-12-02T13:00:00+02:00').getTime());
      expect(slot.end.getTime()).toBeLessThanOrEqual(at('2026-12-02T14:00:00+02:00').getTime());
    }
    expectNearestFirst(marked);
    expectNearestFirst(unmarked);
  });

  it('AC1: the same visit in another area marks nothing and keeps nearest-first order', () => {
    const regular = worker({
      id: 'r',
      shifts: [shift('b2', '2026-12-02T14:00:00+02:00', '2026-12-02T15:00:00+02:00', 'Espoo')],
    });
    const { regular: slots } = proposalOptions(regularRequest, [regular]);
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((slot) => !slot.sameArea)).toBe(true);
    expectNearestFirst(slots);
  });
});
