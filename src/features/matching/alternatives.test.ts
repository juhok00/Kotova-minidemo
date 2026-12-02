// Alternative slots (AC12).
import { describe, expect, it } from 'vitest';
import { findAlternativeSlots, type AlternativeSlot } from './index';
import { at, range, request, shift, worker } from './__tests__/fixtures';

// Default request: Wed 2026-12-02 10:00 to 13:00 Helsinki (UTC+2), 3 h, now 2026-11-25 08:00.
const THREE_HOURS = 3 * 3_600_000;
const onlyOn = (isoWeekday: number) => [{ isoWeekday, startLocal: '00:00', endLocal: '24:00' }];
const starts = (slots: AlternativeSlot[]) => slots.map((s) => s.start.toISOString());
const iso = (local: string) => at(local).toISOString();

describe('findAlternativeSlots', () => {
  it('AC12: returns the 3 nearest slots with the same duration, earlier first on ties', () => {
    const slots = findAlternativeSlots(request(), [worker({ id: 'w' })]);
    expect(slots).toEqual([
      {
        start: at('2026-12-02T09:30:00+02:00'),
        end: at('2026-12-02T12:30:00+02:00'),
        bestWorkerId: 'w',
      },
      {
        start: at('2026-12-02T10:30:00+02:00'),
        end: at('2026-12-02T13:30:00+02:00'),
        bestWorkerId: 'w',
      },
      {
        start: at('2026-12-02T09:00:00+02:00'),
        end: at('2026-12-02T12:00:00+02:00'),
        bestWorkerId: 'w',
      },
    ]);
  });

  it('AC12: never starts before 07:00 Helsinki', () => {
    // Only Thursday is possible; the nearest Thursday slots are the earliest ones.
    const slots = findAlternativeSlots(request(), [worker({ id: 'w', availability: onlyOn(4) })]);
    expect(starts(slots)).toEqual([
      iso('2026-12-03T07:00:00+02:00'),
      iso('2026-12-03T07:30:00+02:00'),
      iso('2026-12-03T08:00:00+02:00'),
    ]);
  });

  it('AC12: never ends after 21:00 Helsinki', () => {
    // Only Tuesday is possible; the nearest Tuesday slots are the latest ones (18:00 to 21:00).
    const slots = findAlternativeSlots(request(), [worker({ id: 'w', availability: onlyOn(2) })]);
    expect(starts(slots)).toEqual([
      iso('2026-12-01T18:00:00+02:00'),
      iso('2026-12-01T17:30:00+02:00'),
      iso('2026-12-01T17:00:00+02:00'),
    ]);
    for (const slot of slots) expect(slot.end.getTime() - slot.start.getTime()).toBe(THREE_HOURS);
  });

  it('AC12: looks 3 calendar days back and forward, not 4', () => {
    // Sunday: 2026-11-29 is 3 days before (allowed), 2026-12-06 is 4 days after (not allowed).
    const sunday = findAlternativeSlots(request(), [worker({ id: 'w', availability: onlyOn(7) })]);
    expect(starts(sunday)[0]).toBe(iso('2026-11-29T18:00:00+02:00'));
    expect(sunday.every((s) => s.start < at('2026-11-30T00:00:00+02:00'))).toBe(true);

    // Saturday: 2026-11-28 is 4 days before (not allowed), 2026-12-05 is 3 days after (allowed).
    const saturday = findAlternativeSlots(request(), [
      worker({ id: 'w', availability: onlyOn(6) }),
    ]);
    expect(starts(saturday)[0]).toBe(iso('2026-12-05T07:00:00+02:00'));
    expect(saturday.every((s) => s.start > at('2026-12-05T00:00:00+02:00'))).toBe(true);
  });

  it('AC12: is empty when the only possible day is 4 days away', () => {
    const allDay = (day: string) => ({
      range: range(`${day}T00:00:00+02:00`, `${day}T23:59:00+02:00`),
      reason: '',
    });
    // Sunday only, and absent on Sunday 2026-11-29: the next Sunday 2026-12-06 is 4 days after.
    const sundays = worker({ id: 'w', availability: onlyOn(7), absences: [allDay('2026-11-29')] });
    expect(findAlternativeSlots(request(), [sundays])).toEqual([]);
    // Saturday only, and absent on Saturday 2026-12-05: 2026-11-28 is 4 days before.
    const saturdays = worker({
      id: 'w',
      availability: onlyOn(6),
      absences: [allDay('2026-12-05')],
    });
    expect(findAlternativeSlots(request(), [saturdays])).toEqual([]);
  });

  it('AC12: is empty when nobody can ever qualify', () => {
    expect(findAlternativeSlots(request(), [worker({ id: 'w', skills: [] })])).toEqual([]);
    expect(findAlternativeSlots(request(), [])).toEqual([]);
  });

  it('AC12: no slot starts before now + 2 h (exactly now + 2 h is allowed)', () => {
    const w = worker({ id: 'w' });
    const atCutoff = findAlternativeSlots(request({ now: at('2026-12-02T08:30:00+02:00') }), [w]);
    expect(starts(atCutoff)).toEqual([
      iso('2026-12-02T10:30:00+02:00'),
      iso('2026-12-02T11:00:00+02:00'),
      iso('2026-12-02T11:30:00+02:00'),
    ]);

    const afterCutoff = findAlternativeSlots(request({ now: at('2026-12-02T08:31:00+02:00') }), [
      w,
    ]);
    expect(starts(afterCutoff)).toEqual([
      iso('2026-12-02T11:00:00+02:00'),
      iso('2026-12-02T11:30:00+02:00'),
      iso('2026-12-02T12:00:00+02:00'),
    ]);
  });

  it('AC12: bestWorkerId is the top-ranked eligible cleaner for that slot', () => {
    // Both can work on Wednesday; the one who knows the site ranks higher.
    const familiar = worker({
      id: 'familiar',
      availability: onlyOn(3),
      shifts: [
        shift('past', '2026-11-18T08:00:00+02:00', '2026-11-18T09:00:00+02:00', 'Keskusta', 'S1'),
      ],
    });
    const other = worker({ id: 'other' });
    const slots = findAlternativeSlots(request(), [other, familiar]);
    expect(slots.map((s) => s.bestWorkerId)).toEqual(['familiar', 'familiar', 'familiar']);
  });

  it('AC12: skips slots where the only cleaner is busy', () => {
    // Shifts 08:00 to 09:30 and 12:30 to 14:00, same area, so no travel buffer.
    const w = worker({
      id: 'w',
      shifts: [
        shift('a', '2026-12-02T08:00:00+02:00', '2026-12-02T09:30:00+02:00'),
        shift('b', '2026-12-02T12:30:00+02:00', '2026-12-02T14:00:00+02:00'),
      ],
    });
    const slots = findAlternativeSlots(request(), [w]);
    // Every start from 07:00 to 13:30 overlaps a shift except 09:30 to 12:30, which only
    // touches both. The next free starts are 14:00 and 14:30.
    expect(starts(slots)).toEqual([
      iso('2026-12-02T09:30:00+02:00'),
      iso('2026-12-02T14:00:00+02:00'),
      iso('2026-12-02T14:30:00+02:00'),
    ]);
  });

  it('AC12: uses the Helsinki local grid on a DST day', () => {
    // Request Sat 2026-03-28 10:00 (UTC+2); only Sunday 2026-03-29 (clocks change, UTC+3) works.
    const req = request({
      range: range('2026-03-28T10:00:00+02:00', '2026-03-28T13:00:00+02:00'),
      now: at('2026-03-01T00:00:00Z'),
    });
    const slots = findAlternativeSlots(req, [worker({ id: 'w', availability: onlyOn(7) })]);
    expect(starts(slots)).toEqual([
      iso('2026-03-29T07:00:00+03:00'),
      iso('2026-03-29T07:30:00+03:00'),
      iso('2026-03-29T08:00:00+03:00'),
    ]);
    for (const slot of slots) expect(slot.end.getTime() - slot.start.getTime()).toBe(THREE_HOURS);
  });
});
