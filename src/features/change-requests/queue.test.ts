import { describe, expect, it } from 'vitest';
import { affectedStartOf, buildQueue, type QueueRequest } from './queue';
import type { RequestStatus } from './types';

const NOW = new Date('2026-12-02T10:00:00Z');
const HOUR = 3_600_000;
const MINUTE = 60_000;

const inMs = (offsetMs: number): Date => new Date(NOW.getTime() + offsetMs);

/** A request whose booking starts `startOffsetMs` from NOW and lasts 3 h. */
function queueRequest(
  id: string,
  startOffsetMs: number,
  overrides: Partial<QueueRequest> = {},
): QueueRequest {
  const start = inMs(startOffsetMs);
  return {
    id,
    status: 'new',
    kind: 'move',
    customerName: 'Asiakas Oy',
    siteName: 'Kohde',
    bookingRange: { start, end: new Date(start.getTime() + 3 * HOUR) },
    requestedStart: null,
    requestedDurationMinutes: null,
    requestedTasks: null,
    createdAt: inMs(-10 * 24 * HOUR),
    ...overrides,
  };
}

describe('buildQueue', () => {
  it('AC2: keeps only new and awaiting_customer requests', () => {
    const statuses: RequestStatus[] = [
      'new',
      'awaiting_customer',
      'approved',
      'rejected',
      'cancelled',
    ];
    const requests = statuses.map((status) => queueRequest(status, 72 * HOUR, { status }));

    const ids = buildQueue(requests, NOW).map((item) => item.id);

    expect(ids.sort()).toEqual(['awaiting_customer', 'new']);
  });

  it('AC2: an empty input gives an empty queue', () => {
    expect(buildQueue([], NOW)).toEqual([]);
  });

  it('AC2: a requested start earlier than the original counts: under 24 h is short notice', () => {
    const request = queueRequest('earlier', 72 * HOUR, { requestedStart: inMs(5 * HOUR) });

    const [item] = buildQueue([request], NOW);

    expect(item.urgency).toBe('short_notice');
    expect(item.affectedStart).toEqual(inMs(5 * HOUR));
  });

  it('AC2: exactly 24 h left is advance, one minute less is short notice (computed now)', () => {
    const exactly = queueRequest('exactly', 24 * HOUR);
    const under = queueRequest('under', 24 * HOUR - MINUTE);

    const byId = Object.fromEntries(buildQueue([exactly, under], NOW).map((i) => [i.id, i]));

    expect(byId.exactly.urgency).toBe('advance');
    expect(byId.under.urgency).toBe('short_notice');
  });

  it('AC2: a request filed as advance becomes short notice when read later', () => {
    const request = queueRequest('aging', 30 * HOUR);

    expect(buildQueue([request], NOW)[0].urgency).toBe('advance');
    expect(buildQueue([request], inMs(10 * HOUR))[0].urgency).toBe('short_notice');
  });

  it('AC2: a booking that already started is in progress and comes first', () => {
    const started = queueRequest('started', -HOUR);
    const soon = queueRequest('soon', 2 * HOUR);

    const queue = buildQueue([soon, started], NOW);

    expect(queue.map((i) => i.id)).toEqual(['started', 'soon']);
    expect(queue[0].urgency).toBe('in_progress');
  });

  it('AC2: orders by tier, then the earliest affected start inside a tier', () => {
    const advanceLate = queueRequest('advance-late', 72 * HOUR);
    const advanceEarly = queueRequest('advance-early', 48 * HOUR);
    const shortLate = queueRequest('short-late', 20 * HOUR);
    // Original start is far away, but the move to 3 h from now makes it the most urgent.
    const shortEarly = queueRequest('short-early', 96 * HOUR, { requestedStart: inMs(3 * HOUR) });

    const ids = buildQueue([advanceLate, shortLate, advanceEarly, shortEarly], NOW).map(
      (i) => i.id,
    );

    expect(ids).toEqual(['short-early', 'short-late', 'advance-early', 'advance-late']);
  });
});

describe('affectedStartOf', () => {
  it('AC2: takes the earlier of the booking start and the requested start', () => {
    expect(affectedStartOf(inMs(10 * HOUR), inMs(2 * HOUR))).toEqual(inMs(2 * HOUR));
    expect(affectedStartOf(inMs(2 * HOUR), inMs(10 * HOUR))).toEqual(inMs(2 * HOUR));
  });

  it('AC2: uses the booking start when there is no requested start', () => {
    expect(affectedStartOf(inMs(10 * HOUR), null)).toEqual(inMs(10 * HOUR));
  });
});
