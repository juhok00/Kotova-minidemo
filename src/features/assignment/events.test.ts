// Event log lines (plan 006, AC11).
import { describe, expect, it } from 'vitest';
import { describeEvent } from './events';

const NAMES = new Map([['w-pekka', 'Pekka Virtanen']]);
const line = (action: string, details: Record<string, unknown> = {}) =>
  describeEvent({ action, details }, NAMES);

describe('AC11: describeEvent', () => {
  it('AC11: request_created', () => {
    expect(line('request_created')).toBe('Asiakas lähetti pyynnön');
  });

  it('AC11: assigned shows the cleaner name', () => {
    expect(line('assigned', { worker_id: 'w-pekka' })).toBe('Määrätty: Pekka Virtanen');
  });

  it('AC11: override_assigned shows the cleaner and the reason', () => {
    expect(
      line('override_assigned', { worker_id: 'w-pekka', override_reason: 'Ainoa vapaa' }),
    ).toBe('Määrätty ohituksella: Pekka Virtanen. Perustelu: Ainoa vapaa');
  });

  it('AC11: override_assigned without a reason still names the cleaner', () => {
    expect(line('override_assigned', { worker_id: 'w-pekka' })).toBe(
      'Määrätty ohituksella: Pekka Virtanen',
    );
  });

  it('AC11: assign_conflict names the cleaner', () => {
    expect(line('assign_conflict', { worker_id: 'w-pekka' })).toBe(
      'Määräys epäonnistui, Pekka Virtanen ehdittiin varata',
    );
  });

  it('AC11: rejected shows the reason given to the customer', () => {
    expect(line('rejected', { reason: 'Ei tekijöitä' })).toBe(
      'Hylätty. Perustelu asiakkaalle: Ei tekijöitä',
    );
  });

  it('AC11: rejected without a reason does not print an empty reason', () => {
    expect(line('rejected')).toBe('Hylätty');
  });

  it('AC11: proposed and slot_chosen have Finnish fallbacks', () => {
    expect(line('proposed')).toBe('Ajat ehdotettu');
    expect(line('slot_chosen')).toBe('Asiakas valitsi ajan');
  });

  it('AC11: an unknown or missing worker id reads "tuntematon siivooja"', () => {
    expect(line('assigned', { worker_id: 'w-ghost' })).toBe('Määrätty: tuntematon siivooja');
    expect(line('assigned')).toBe('Määrätty: tuntematon siivooja');
  });

  it('AC11: an unknown action gives a generic line instead of crashing', () => {
    expect(line('something_new', { worker_id: 42 })).toBe('Muu tapahtuma');
  });
});
