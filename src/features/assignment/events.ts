/** An audit_log row as the event query returns it. */
export type AuditEvent = {
  id: number;
  createdAt: Date;
  action: string;
  details: Record<string, unknown>;
};

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** One Finnish line for a request's event log. Worker ids are shown as names. */
export function describeEvent(
  event: Pick<AuditEvent, 'action' | 'details'>,
  workerNames: ReadonlyMap<string, string>,
): string {
  const workerId = text(event.details.worker_id);
  const worker = workerNames.get(workerId) ?? 'tuntematon siivooja';
  switch (event.action) {
    case 'request_created':
      return 'Asiakas lähetti pyynnön';
    case 'assigned':
      return `Määrätty: ${worker}`;
    case 'override_assigned': {
      const reason = text(event.details.override_reason);
      return reason
        ? `Määrätty poikkeuksena: ${worker}. Perustelu: ${reason}`
        : `Määrätty poikkeuksena: ${worker}`;
    }
    case 'assign_conflict':
      return `Määräys epäonnistui, ${worker} ehdittiin varata`;
    case 'rejected': {
      const reason = text(event.details.reason);
      return reason ? `Hylätty. Perustelu asiakkaalle: ${reason}` : 'Hylätty';
    }
    case 'proposed':
      return 'Ajat ehdotettu';
    case 'slot_chosen':
      return 'Asiakas valitsi ajan';
    case 'demo_reset':
      return 'Demodata palautettu';
    default:
      return 'Muu tapahtuma';
  }
}

/** Filters on the events page (`?tyyppi=`), each a set of audit actions; null means all. */
export const EVENT_FILTERS = {
  kaikki: { label: 'Kaikki', actions: null },
  maaraykset: { label: 'Määräykset', actions: ['assigned', 'override_assigned'] },
  poikkeukset: { label: 'Poikkeukset', actions: ['override_assigned'] },
  hylkaykset: { label: 'Hylkäykset', actions: ['rejected'] },
  pyynnot: { label: 'Pyynnöt', actions: ['request_created'] },
} as const satisfies Record<string, { label: string; actions: readonly string[] | null }>;

export type EventFilterKey = keyof typeof EVENT_FILTERS;

/** The filter for a `?tyyppi=` value; anything unknown shows all events. */
export function eventFilterKey(value: unknown): EventFilterKey {
  return typeof value === 'string' && Object.hasOwn(EVENT_FILTERS, value)
    ? (value as EventFilterKey)
    : 'kaikki';
}
