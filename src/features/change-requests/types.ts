import type {
  Qualification,
  RegularCleaner,
  RegularSchedule,
  Service,
  SiteKind,
  Task,
  TimeRange,
  UrgencyTier,
} from '@/features/matching';

export const REQUEST_STATUSES = [
  'new',
  'awaiting_customer',
  'approved',
  'rejected',
  'cancelled',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** A move, a scope change, or skipping one regular visit (plan 013). */
export type RequestKind = 'move' | 'scope' | 'skip';

/** What the customer asks for. Exactly the columns a customer may insert. */
export type ChangeRequestInput = {
  kind: RequestKind;
  requestedStart: Date | null;
  requestedDurationMinutes: number | null;
  requestedTasks: Task[] | null;
  customerNote: string;
};

/** A time offered to the customer. Never the cleaner, only the regular cleaner's first name. */
export type CustomerSlotOffer = { start: Date; end: Date; regularFirstName: string | null };

/** A request as the customer sees it, with the booking it is about. */
export type CustomerChangeRequest = {
  id: string;
  bookingId: string;
  siteName: string;
  bookingStart: Date | null;
  kind: RequestKind;
  requestedStart: Date | null;
  requestedDurationMinutes: number | null;
  requestedTasks: Task[] | null;
  customerNote: string;
  status: RequestStatus;
  decisionReason: string | null;
  createdAt: Date;
  /** The offered times while the request waits for the customer's choice; empty otherwise. */
  offers: CustomerSlotOffer[];
};

/** An open request in the supervisor's queue, with urgency computed when it was read. */
export type SupervisorQueueItem = {
  id: string;
  status: RequestStatus;
  kind: RequestKind;
  customerName: string;
  siteName: string;
  bookingRange: TimeRange;
  requestedStart: Date | null;
  requestedDurationMinutes: number | null;
  requestedTasks: Task[] | null;
  createdAt: Date;
  urgency: UrgencyTier;
  /** The earlier of the original and the requested start: what the urgency is measured from. */
  affectedStart: Date;
};

/** One request with everything the supervisor's detail page and the matching need. */
export type RequestDetail = {
  id: string;
  status: RequestStatus;
  kind: RequestKind;
  requestedStart: Date | null;
  requestedDurationMinutes: number | null;
  requestedTasks: Task[] | null;
  customerNote: string;
  /** The supervisor's reason for a rejection; the customer sees it. */
  decisionReason: string | null;
  createdAt: Date;
  customerName: string;
  booking: {
    id: string;
    range: TimeRange;
    tasks: Task[];
    status: 'scheduled' | 'cancelled';
    service: Service;
    schedule: RegularSchedule | null;
  };
  site: {
    id: string;
    name: string;
    kind: SiteKind;
    /** A short description of a business site, for example "Toimisto"; display only. */
    siteType: string | null;
    address: string;
    area: string;
    requiredQualifications: Qualification[];
  };
  /** The cleaner on the booking's active shift, if any. */
  currentWorker: { id: string; name: string } | null;
  /** The site's regular cleaner (vakiosiivooja), if the site has regular visits. */
  regularCleaner: RegularCleaner | null;
};
