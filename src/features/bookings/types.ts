import type { Task, TimeRange } from '@/features/matching';

export type BookingStatus = 'scheduled' | 'cancelled';

/** A booking as the customer sees it. There is no cleaner here on purpose (privacy). */
export type CustomerBooking = {
  id: string;
  siteName: string;
  range: TimeRange;
  tasks: Task[];
  status: BookingStatus;
};

export type CustomerSite = { id: string; name: string; address: string };
