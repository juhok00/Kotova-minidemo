import type { ReactNode } from 'react';
import { serviceLabel } from '@/features/matching';
import { formatBookingTime, formatTasks } from '../format';
import type { CustomerBooking } from '../types';

export type BookingListItem = {
  booking: CustomerBooking;
  /** What the customer can do with this booking: a link, or why nothing can be done. */
  action: ReactNode;
};

/** Upcoming bookings. Customers never see who cleans, only that a cleaner is confirmed. */
export function BookingList({ items }: { items: readonly BookingListItem[] }) {
  if (items.length === 0) return <p className="text-slate-600">Ei tulevia siivouksia.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {items.map(({ booking, action }) => (
        <li
          key={booking.id}
          className="flex flex-col gap-2 rounded-md border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="font-medium">{booking.siteName}</p>
            <p className="text-sm text-slate-700">
              {serviceLabel(booking.service, booking.schedule)}
            </p>
            <p className="text-sm">{formatBookingTime(booking.range)}</p>
            <p className="text-sm text-slate-600">{formatTasks(booking.tasks)}</p>
            <p className="text-sm text-green-800">Siivooja vahvistettu</p>
          </div>
          <div className="text-sm">{action}</div>
        </li>
      ))}
    </ul>
  );
}
