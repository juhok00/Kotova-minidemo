import type { Task } from '@/features/matching';

export const REQUEST_STATUSES = [
  'new',
  'awaiting_customer',
  'approved',
  'rejected',
  'cancelled',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export type RequestKind = 'move' | 'scope';

/** What the customer asks for. Exactly the columns a customer may insert. */
export type ChangeRequestInput = {
  kind: RequestKind;
  requestedStart: Date | null;
  requestedDurationMinutes: number | null;
  requestedTasks: Task[] | null;
  customerNote: string;
};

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
};
