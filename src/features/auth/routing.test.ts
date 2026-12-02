import { describe, expect, it } from 'vitest';
import { authStateFromClaims, resolveRoute } from './routing';

describe('resolveRoute', () => {
  it('AC3: anonymous user may open the login page only', () => {
    expect(resolveRoute('/kirjaudu', 'anonymous')).toBeNull();
    for (const path of ['/', '/asiakas', '/tyonjohto', '/asiakas/pyynnot/uusi', '/muu']) {
      expect(resolveRoute(path, 'anonymous')).toBe('/kirjaudu');
    }
  });

  it('AC3: logged-in users are sent from / and /kirjaudu to their role home', () => {
    expect(resolveRoute('/', 'customer')).toBe('/asiakas');
    expect(resolveRoute('/kirjaudu', 'customer')).toBe('/asiakas');
    expect(resolveRoute('/', 'supervisor')).toBe('/tyonjohto');
    expect(resolveRoute('/kirjaudu', 'supervisor')).toBe('/tyonjohto');
  });

  it('AC3: a customer in the supervisor area goes to /asiakas', () => {
    expect(resolveRoute('/tyonjohto', 'customer')).toBe('/asiakas');
    expect(resolveRoute('/tyonjohto/pyynnot/123', 'customer')).toBe('/asiakas');
  });

  it('AC3: a supervisor in the customer area goes to /tyonjohto', () => {
    expect(resolveRoute('/asiakas', 'supervisor')).toBe('/tyonjohto');
    expect(resolveRoute('/asiakas/pyynnot/uusi', 'supervisor')).toBe('/tyonjohto');
  });

  it('AC3: each role may open its own area', () => {
    expect(resolveRoute('/asiakas', 'customer')).toBeNull();
    expect(resolveRoute('/asiakas/pyynnot/uusi', 'customer')).toBeNull();
    expect(resolveRoute('/tyonjohto', 'supervisor')).toBeNull();
    expect(resolveRoute('/tyonjohto/pyynnot/123', 'supervisor')).toBeNull();
  });

  it('AC3: a path that only starts with the area name is not that area', () => {
    expect(resolveRoute('/tyonjohtoX', 'customer')).toBeNull();
    expect(resolveRoute('/asiakasX', 'supervisor')).toBeNull();
  });

  it('AC3: a trailing slash does not bypass the role check', () => {
    expect(resolveRoute('/asiakas/', 'supervisor')).toBe('/tyonjohto');
    expect(resolveRoute('/tyonjohto/', 'customer')).toBe('/asiakas');
    expect(resolveRoute('/kirjaudu/', 'customer')).toBe('/asiakas');
  });

  it('AC3: a user with an unknown role is sent to the role error page', () => {
    for (const path of ['/', '/asiakas', '/tyonjohto', '/asiakas/pyynnot/uusi']) {
      expect(resolveRoute(path, 'unknown_role')).toBe('/kirjaudu?virhe=rooli');
    }
  });
});

describe('authStateFromClaims', () => {
  it('AC3: no claims means anonymous', () => {
    expect(authStateFromClaims(null)).toBe('anonymous');
  });

  it('AC3: a known role in app_metadata is used as is', () => {
    expect(authStateFromClaims({ app_metadata: { role: 'customer' } })).toBe('customer');
    expect(authStateFromClaims({ app_metadata: { role: 'supervisor' } })).toBe('supervisor');
  });

  it('AC3: a missing or unknown role is unknown_role', () => {
    expect(authStateFromClaims({ sub: 'x' })).toBe('unknown_role');
    expect(authStateFromClaims({ app_metadata: {} })).toBe('unknown_role');
    expect(authStateFromClaims({ app_metadata: { role: 'admin' } })).toBe('unknown_role');
  });

  it('AC3: a role in user_metadata (editable by the user) is not trusted', () => {
    expect(authStateFromClaims({ user_metadata: { role: 'supervisor' } })).toBe('unknown_role');
  });
});
