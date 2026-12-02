import { describe, expect, it } from 'vitest';
import { parseLoginForm } from './schemas';

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

describe('parseLoginForm', () => {
  it('AC2: accepts an email and a password, trimming the email', () => {
    const result = parseLoginForm(form({ email: '  asiakas1@demo.test ', password: 'salasana' }));
    expect(result).toEqual({
      ok: true,
      data: { email: 'asiakas1@demo.test', password: 'salasana' },
    });
  });

  it('AC2: an empty email gives an email field error only', () => {
    const result = parseLoginForm(form({ email: '', password: 'salasana' }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.email).toBe('Anna sähköpostiosoite.');
    expect(result.fieldErrors.password).toBeUndefined();
  });

  it('AC2: a whitespace-only email counts as empty', () => {
    const result = parseLoginForm(form({ email: '   ', password: 'salasana' }));
    expect(result.ok).toBe(false);
  });

  it('AC2: an empty password gives a password field error only', () => {
    const result = parseLoginForm(form({ email: 'asiakas1@demo.test', password: '' }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.password).toBe('Anna salasana.');
    expect(result.fieldErrors.email).toBeUndefined();
  });

  it('AC2: missing fields give both field errors', () => {
    const result = parseLoginForm(new FormData());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.email).toBeDefined();
    expect(result.fieldErrors.password).toBeDefined();
  });
});
