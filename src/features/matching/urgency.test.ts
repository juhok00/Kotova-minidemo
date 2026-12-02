import { describe, expect, it } from 'vitest';
import { compareQueueItems, computeUrgency, type QueueItem } from './index';

const start = new Date('2026-12-05T09:00:00+02:00');
const minutesBefore = (date: Date, minutes: number) => new Date(date.getTime() - minutes * 60_000);
const minutesAfter = (date: Date, minutes: number) => new Date(date.getTime() + minutes * 60_000);

describe('computeUrgency', () => {
  it('AC1: is in_progress when now equals the original start or is after it', () => {
    expect(computeUrgency(start, null, start)).toBe('in_progress');
    expect(computeUrgency(start, null, minutesAfter(start, 30))).toBe('in_progress');
  });

  it('AC1: is advance at exactly 24 h and short_notice one minute later', () => {
    expect(computeUrgency(start, null, minutesBefore(start, 24 * 60))).toBe('advance');
    expect(computeUrgency(start, null, minutesBefore(start, 24 * 60 - 1))).toBe('short_notice');
  });

  it('AC1: a requested start earlier than the original counts', () => {
    const now = minutesBefore(start, 48 * 60);
    const requestedEarlier = minutesAfter(now, 10 * 60);
    expect(computeUrgency(start, requestedEarlier, now)).toBe('short_notice');
  });

  it('AC1: a later requested start does not lower urgency of a soon original start', () => {
    const now = minutesBefore(start, 2 * 60);
    expect(computeUrgency(start, minutesAfter(start, 7 * 24 * 60), now)).toBe('short_notice');
    const farNow = minutesBefore(start, 72 * 60);
    expect(computeUrgency(start, minutesAfter(start, 60), farNow)).toBe('advance');
  });
});

describe('compareQueueItems', () => {
  it('AC2: orders in progress, short notice, advance, then earliest affected start', () => {
    const item = (urgency: QueueItem['urgency'], iso: string): QueueItem => ({
      urgency,
      affectedStart: new Date(iso),
    });
    const advanceLate = item('advance', '2026-12-10T09:00:00Z');
    const advanceEarly = item('advance', '2026-12-04T09:00:00Z');
    const shortLate = item('short_notice', '2026-12-02T15:00:00Z');
    const shortEarly = item('short_notice', '2026-12-02T11:00:00Z');
    const inProgress = item('in_progress', '2026-12-02T13:00:00Z');

    const sorted = [advanceLate, shortLate, advanceEarly, inProgress, shortEarly].sort(
      compareQueueItems,
    );
    expect(sorted).toEqual([inProgress, shortEarly, shortLate, advanceEarly, advanceLate]);
  });
});
