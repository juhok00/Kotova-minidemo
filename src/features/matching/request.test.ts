import { describe, expect, it } from 'vitest';
import {
  requiredSkillsForTasks,
  resolveRequestedRange,
  resolveRequestedTasks,
  type BookingForRequest,
} from './index';

const booking: BookingForRequest = {
  range: {
    start: new Date('2026-12-05T09:00:00+02:00'),
    end: new Date('2026-12-05T12:00:00+02:00'),
  },
  tasks: ['perussiivous'],
};
const noChange = { requestedStart: null, requestedDurationMinutes: null, requestedTasks: null };

describe('resolveRequestedRange and resolveRequestedTasks', () => {
  it('AC3: a move keeps the duration and tasks', () => {
    const request = { ...noChange, requestedStart: new Date('2026-12-06T13:00:00+02:00') };
    expect(resolveRequestedRange(booking, request)).toEqual({
      start: new Date('2026-12-06T13:00:00+02:00'),
      end: new Date('2026-12-06T16:00:00+02:00'),
    });
    expect(resolveRequestedTasks(booking, request)).toEqual(['perussiivous']);
  });

  it('AC3: a duration change keeps the start', () => {
    const request = { ...noChange, requestedDurationMinutes: 90 };
    expect(resolveRequestedRange(booking, request)).toEqual({
      start: booking.range.start,
      end: new Date('2026-12-05T10:30:00+02:00'),
    });
  });

  it('AC3: a tasks change replaces the tasks and keeps the range', () => {
    const request = {
      ...noChange,
      requestedTasks: ['perussiivous', 'tehodesinfiointi'] as const,
    };
    expect(resolveRequestedTasks(booking, request)).toEqual(['perussiivous', 'tehodesinfiointi']);
    expect(resolveRequestedRange(booking, request)).toEqual(booking.range);
  });

  it('AC3: move and duration together use both', () => {
    const request = {
      ...noChange,
      requestedStart: new Date('2026-12-06T13:00:00+02:00'),
      requestedDurationMinutes: 60,
    };
    expect(resolveRequestedRange(booking, request)).toEqual({
      start: new Date('2026-12-06T13:00:00+02:00'),
      end: new Date('2026-12-06T14:00:00+02:00'),
    });
  });
});

describe('requiredSkillsForTasks', () => {
  it('AC3: is the union of the task skills without duplicates', () => {
    const skills = requiredSkillsForTasks([
      'perussiivous',
      'keittiosiivous',
      'perussiivous',
      'tehodesinfiointi',
    ]);
    expect([...skills].sort()).toEqual(['desinfiointi', 'keittio', 'perus']);
  });

  it('AC3: is empty for no tasks', () => {
    expect([...requiredSkillsForTasks([])]).toEqual([]);
  });
});
