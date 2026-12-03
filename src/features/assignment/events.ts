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

function count(value: unknown): number {
  return Array.isArray(value) ? value.length : 0;
}

/** 'YYYY-MM-DD' as '22.12.2026'; anything else as it is. */
function finnishDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${Number(match[3])}.${Number(match[2])}.${match[1]}` : value;
}

/** The line for a regular visit handed to another cleaner (no request behind it). */
function reassignedLine(
  details: Record<string, unknown>,
  workerNames: ReadonlyMap<string, string>,
) {
  const name = (id: unknown) => workerNames.get(text(id)) ?? 'tuntematon siivooja';
  const site = text(details.site_name);
  const kept = count(details.kept);
  return (
    `Vakiosiivooja vaihdettu${site ? ` (${site})` : ''}: ${name(details.worker_id)} ` +
    `${finnishDate(text(details.from))} alkaen, aiemmin ${name(details.previous_worker_id)}. ` +
    `Siirretty ${count(details.moved)} käyntiä` +
    (kept > 0 ? `, ennallaan ${kept}.` : '.')
  );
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
    case 'assign_conflict': {
      const note = text(event.details.note);
      return note
        ? `Määräys epäonnistui, ${worker}: ${note}`
        : `Määräys epäonnistui, ${worker} ehdittiin varata`;
    }
    case 'rejected': {
      const reason = text(event.details.reason);
      return reason ? `Hylätty. Perustelu asiakkaalle: ${reason}` : 'Hylätty';
    }
    case 'proposed': {
      const slots = count(event.details.slots);
      return slots > 0 ? `Ajat ehdotettu asiakkaalle (${slots})` : 'Ajat ehdotettu';
    }
    case 'slot_chosen':
      return workerId ? `Asiakas valitsi ajan, määrätty: ${worker}` : 'Asiakas valitsi ajan';
    case 'slots_declined':
      return 'Asiakas: mikään ehdotetuista ajoista ei sovi';
    case 'skip_approved':
      return 'Väliin jättäminen hyväksytty, käynti peruttu';
    case 'regular_visit_reassigned':
      return reassignedLine(event.details, workerNames);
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
  vakiosiivoojat: { label: 'Vakiosiivoojat', actions: ['regular_visit_reassigned'] },
} as const satisfies Record<string, { label: string; actions: readonly string[] | null }>;

export type EventFilterKey = keyof typeof EVENT_FILTERS;

/** The filter for a `?tyyppi=` value; anything unknown shows all events. */
export function eventFilterKey(value: unknown): EventFilterKey {
  return typeof value === 'string' && Object.hasOwn(EVENT_FILTERS, value)
    ? (value as EventFilterKey)
    : 'kaikki';
}
