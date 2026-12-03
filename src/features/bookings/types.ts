import type { RegularSchedule, Service, SiteKind, Task, TimeRange } from '@/features/matching';

export type BookingStatus = 'scheduled' | 'cancelled';

/** A booking as the customer sees it. There is no cleaner here on purpose (privacy). */
export type CustomerBooking = {
  id: string;
  siteName: string;
  siteKind: SiteKind;
  service: Service;
  /** When the booking comes from a regular visit; null for a one-off booking. */
  schedule: RegularSchedule | null;
  range: TimeRange;
  tasks: Task[];
  status: BookingStatus;
};

export type CustomerSite = {
  id: string;
  name: string;
  address: string;
  /** The first name of the site's regular cleaner, the only cleaner data a customer sees. */
  regularFirstName: string | null;
};
