import { formatHours, TASK_LABELS } from '@/features/matching';
import { formatHelsinkiDateTime } from '@/shared/time';
import type { CustomerChangeRequest, RequestKind, RequestStatus } from './types';

/** A booking can have at most one request in these statuses (unique index in the database). */
export const OPEN_STATUSES: readonly RequestStatus[] = ['new', 'awaiting_customer'];

export const STATUS_LABELS: Readonly<Record<RequestStatus, string>> = {
  new: 'Käsittelyssä',
  awaiting_customer: 'Odottaa valintaasi',
  approved: 'Hyväksytty',
  rejected: 'Hylätty',
  cancelled: 'Peruttu',
};

export const BLOCK_REASONS = {
  started: 'Siivous on jo alkanut',
  cancelled: 'Varaus on peruttu',
  openRequest: 'Varauksella on jo käsittelyssä oleva pyyntö',
} as const;

export function isOpenStatus(status: RequestStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

/**
 * Why the customer cannot request a change on this booking, or null when they can. Mirrors the
 * database rules (RLS insert check and the one-open-request index), so the UI explains them.
 */
export function requestBlockReason(
  booking: { range: { start: Date }; status: 'scheduled' | 'cancelled' },
  hasOpenRequest: boolean,
  now: Date,
): string | null {
  if (booking.status === 'cancelled') return BLOCK_REASONS.cancelled;
  if (booking.range.start.getTime() <= now.getTime()) return BLOCK_REASONS.started;
  if (hasOpenRequest) return BLOCK_REASONS.openRequest;
  return null;
}

/** Finnish message for a failed insert, by Postgres error code. */
export function changeRequestErrorMessage(code: string | null | undefined): string {
  switch (code) {
    case '23505':
      return `${BLOCK_REASONS.openRequest}.`;
    case '42501':
      return 'Tätä varausta ei voi enää muuttaa.';
    case '23514':
      return 'Pyyntöä ei voi tehdä tälle varaukselle.';
    default:
      return 'Pyynnön tallennus epäonnistui. Yritä uudelleen.';
  }
}

/** Outcomes of the customer's answer to offered times (`/asiakas?virhe=<code>`). */
export const SLOT_CHOICE_MESSAGES = {
  slot_taken: 'Valitsemasi aika ehdittiin varata. Työnjohto ehdottaa uusia aikoja.',
  requested_time_passed: 'Valitsemasi aika on jo mennyt. Valitse toinen aika.',
  request_not_open: 'Pyyntö on jo käsitelty.',
  booking_not_open: 'Siivous on jo alkanut tai varaus on peruttu.',
  unknown: 'Valinta epäonnistui. Yritä uudelleen.',
} as const;

/** Finnish message for a slot choice outcome code. */
export function slotChoiceMessage(code: unknown): string {
  return typeof code === 'string' && Object.hasOwn(SLOT_CHOICE_MESSAGES, code)
    ? SLOT_CHOICE_MESSAGES[code as keyof typeof SLOT_CHOICE_MESSAGES]
    : SLOT_CHOICE_MESSAGES.unknown;
}

/** The one line of a skip request, for the customer and the supervisor alike. */
export const SKIP_REQUEST_LABEL = 'Jätä käynti väliin';

/** What was asked, as short Finnish lines, for example 'Uusi aika: ti 8.12.2026 klo 13.00'. */
export function describeRequest(
  request: Pick<
    CustomerChangeRequest,
    'requestedStart' | 'requestedDurationMinutes' | 'requestedTasks'
  > & { kind?: RequestKind },
): string[] {
  if (request.kind === 'skip') return [SKIP_REQUEST_LABEL];
  const lines: string[] = [];
  if (request.requestedStart) {
    lines.push(`Uusi aika: ${formatHelsinkiDateTime(request.requestedStart)}`);
  }
  if (request.requestedDurationMinutes !== null) {
    lines.push(`Uusi kesto: ${formatHours(request.requestedDurationMinutes)} h`);
  }
  if (request.requestedTasks) {
    const tasks = request.requestedTasks.map((task) => TASK_LABELS[task]).join(', ');
    lines.push(`Uudet tehtävät: ${tasks}`);
  }
  return lines;
}
