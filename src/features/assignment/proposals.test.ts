// Slot proposals for the customer (plan 013, AC2 and AC3).
import { describe, expect, it } from 'vitest';
import { at, range, request, worker } from '@/features/matching/__tests__/fixtures';
import {
  pickOfferedSlots,
  proposalOptions,
  slotValue,
  type ProposalOptions,
  type SlotOption,
} from './proposals';

// Default request: Wed 2026-12-02 10:00 to 13:00 Helsinki (UTC+2), 3 h.
const iso = (local: string) => at(local).toISOString();
const starts = (slots: SlotOption[]) => slots.map(slotValue);
const regularRequest = request({ regularCleaner: { workerId: 'r', recurrence: 'weekly' } });

describe('proposalOptions', () => {
  it('AC2: lists the regular cleaner first and leaves their starts out of the other list', () => {
    // The regular cleaner is away 12:30 to 14:00, so 10:30 (to 13:30) is not theirs.
    const regular = worker({
      id: 'r',
      name: 'Maija Korhonen',
      absences: [
        { range: range('2026-12-02T12:30:00+02:00', '2026-12-02T14:00:00+02:00'), reason: '' },
      ],
    });
    const other = worker({ id: 'o', name: 'Olli Muu' });

    const options = proposalOptions(regularRequest, [other, regular]);

    expect(starts(options.regular)).toEqual([
      iso('2026-12-02T09:30:00+02:00'),
      iso('2026-12-02T09:00:00+02:00'),
      iso('2026-12-02T08:30:00+02:00'),
    ]);
    for (const slot of options.regular) {
      expect(slot).toMatchObject({ workerId: 'r', workerName: 'Maija Korhonen', isRegular: true });
    }
    // The general nearest three are 9.30, 10.30 and 9.00; only 10.30 is not already listed.
    expect(options.others).toEqual([
      {
        start: at('2026-12-02T10:30:00+02:00'),
        end: at('2026-12-02T13:30:00+02:00'),
        workerId: 'o',
        workerName: 'Olli Muu',
        isRegular: false,
      },
    ]);
  });

  it('AC2: with no regular cleaner only the general list is filled', () => {
    const options = proposalOptions(request(), [worker({ id: 'o', name: 'Olli Muu' })]);
    expect(options.regular).toEqual([]);
    expect(starts(options.others)).toEqual([
      iso('2026-12-02T09:30:00+02:00'),
      iso('2026-12-02T10:30:00+02:00'),
      iso('2026-12-02T09:00:00+02:00'),
    ]);
    expect(options.others.every((slot) => !slot.isRegular && slot.workerId === 'o')).toBe(true);
  });
});

function option(startLocal: string, workerId: string, isRegular: boolean): SlotOption {
  const start = at(startLocal);
  return {
    start,
    end: new Date(start.getTime() + 3 * 3_600_000),
    workerId,
    workerName: workerId,
    isRegular,
  };
}

const OPTIONS: ProposalOptions = {
  regular: [option('2026-12-02T11:00:00+02:00', 'r', true)],
  others: [
    option('2026-12-02T09:30:00+02:00', 'o', false),
    option('2026-12-02T10:30:00+02:00', 'o', false),
    option('2026-12-03T09:00:00+02:00', 'p', false),
  ],
};
const value = (local: string) => iso(local);

describe('pickOfferedSlots', () => {
  it('AC3: accepts one ticked start and returns it with its worker and regular flag', () => {
    expect(pickOfferedSlots(OPTIONS, [value('2026-12-02T11:00:00+02:00')])).toEqual({
      ok: true,
      slots: [OPTIONS.regular[0]],
    });
  });

  it('AC3: accepts three starts from both lists, sorted by start', () => {
    const result = pickOfferedSlots(OPTIONS, [
      value('2026-12-03T09:00:00+02:00'),
      value('2026-12-02T11:00:00+02:00'),
      value('2026-12-02T09:30:00+02:00'),
    ]);
    expect(result).toEqual({
      ok: true,
      slots: [OPTIONS.others[0], OPTIONS.regular[0], OPTIONS.others[2]],
    });
  });

  it('AC3: rejects no ticks and more than three', () => {
    expect(pickOfferedSlots(OPTIONS, [])).toEqual({ ok: false });
    const all = [...OPTIONS.regular, ...OPTIONS.others].map(slotValue);
    expect(all).toHaveLength(4);
    expect(pickOfferedSlots(OPTIONS, all)).toEqual({ ok: false });
  });

  it('AC3: rejects a duplicate, a start not offered and a non-string value', () => {
    const offered = value('2026-12-02T09:30:00+02:00');
    expect(pickOfferedSlots(OPTIONS, [offered, offered])).toEqual({ ok: false });
    expect(pickOfferedSlots(OPTIONS, [offered, value('2026-12-02T12:00:00+02:00')])).toEqual({
      ok: false,
    });
    expect(pickOfferedSlots(OPTIONS, [offered, 42])).toEqual({ ok: false });
  });
});
