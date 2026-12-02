import type { CustomerBooking } from './types';

/** Bookings that have not ended and are not cancelled, in the given order. */
export function upcomingBookings(
  bookings: readonly CustomerBooking[],
  now: Date,
): CustomerBooking[] {
  return bookings.filter(
    (booking) => booking.status === 'scheduled' && booking.range.end.getTime() > now.getTime(),
  );
}
