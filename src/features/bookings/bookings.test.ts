import { describe, expect, it } from 'vitest';
import { formatBookingTime, formatTasks } from './format';
import type { CustomerBooking } from './types';
import { upcomingBookings } from './upcoming';

const NOW = new Date('2026-12-02T10:00:00Z');
const HOUR = 3_600_000;

function booking(
  id: string,
  startOffsetHours: number,
  hours: number,
  status: CustomerBooking['status'] = 'scheduled',
): CustomerBooking {
  const start = new Date(NOW.getTime() + startOffsetHours * HOUR);
  return {
    id,
    siteName: 'Kohde',
    siteKind: 'toimitila',
    service: 'toimitilasiivous',
    schedule: null,
    range: { start, end: new Date(start.getTime() + hours * HOUR) },
    tasks: ['perussiivous'],
    status,
  };
}

describe('upcomingBookings', () => {
  it('AC5: keeps scheduled bookings that have not ended, drops ended and cancelled ones', () => {
    const bookings = [
      booking('ended', -5, 3),
      booking('in-progress', -1, 3),
      booking('future', 24, 3),
      booking('cancelled', 48, 3, 'cancelled'),
      booking('ends-now', -3, 3),
    ];
    expect(upcomingBookings(bookings, NOW).map((b) => b.id)).toEqual(['in-progress', 'future']);
  });
});

describe('formatBookingTime', () => {
  it('AC5: shows the Helsinki start and the duration without a dash range', () => {
    const range = {
      start: new Date('2026-12-08T07:00:00Z'),
      end: new Date('2026-12-08T10:00:00Z'),
    };
    expect(formatBookingTime(range)).toBe('ti 8.12.2026 klo 9.00, kesto 3 h');
  });

  it('AC5: a half hour duration uses a decimal comma', () => {
    const range = {
      start: new Date('2026-12-08T07:00:00Z'),
      end: new Date('2026-12-08T09:30:00Z'),
    };
    expect(formatBookingTime(range)).toBe('ti 8.12.2026 klo 9.00, kesto 2,5 h');
  });
});

describe('formatTasks', () => {
  it('AC5: shows Finnish task names', () => {
    expect(formatTasks(['keittiosiivous', 'tehodesinfiointi'])).toBe(
      'Keittiösiivous, Tehodesinfiointi',
    );
  });
});
