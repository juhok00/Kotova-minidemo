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
        ? `Määrätty ohituksella: ${worker}. Perustelu: ${reason}`
        : `Määrätty ohituksella: ${worker}`;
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
    default:
      return 'Muu tapahtuma';
  }
}
