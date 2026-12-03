// Return path for back links (plan 010, AC1 to AC3).
import { describe, expect, it } from 'vitest';
import { backLink, RETURN_PARAM, safeReturnPath, withReturnPath } from './index';

const CALENDAR =
  '/tyonjohto/kalenteri?kuukausi=2026-12&siivooja=3f2b8c1e-9d4a-4e7b-8a61-0c5d2e9f7a13&paiva=2026-12-09';

/** A valid path under /tyonjohto/ of exactly `length` characters. */
function pathOfLength(length: number): string {
  const prefix = '/tyonjohto/';
  return prefix + 'a'.repeat(length - prefix.length);
}

describe('AC1: safeReturnPath', () => {
  it.each([[CALENDAR], ['/tyonjohto/siivoojat']])('AC1: accepts %s', (path) => {
    expect(safeReturnPath(path)).toBe(path);
  });

  it.each<[string, unknown]>([
    ['undefined', undefined],
    ['an array', ['/tyonjohto/siivoojat']],
    ['a number', 42],
    ['an object', { path: '/tyonjohto/siivoojat' }],
    ['an empty string', ''],
    ['the queue itself without a slash', '/tyonjohto'],
    ['a look-alike prefix', '/tyonjohtoX/a'],
    ['the customer area', '/asiakas'],
    ['an absolute URL', 'https://evil.example/tyonjohto/'],
    ['a protocol-relative URL', '//evil.example'],
    ['a double slash inside the path', '/tyonjohto//evil.example'],
    ['a double slash without a dot', '/tyonjohto//kalenteri'],
    ['a parent segment', '/tyonjohto/../asiakas'],
    ['a backslash', '/tyonjohto/a\\b'],
    ['a fragment', '/tyonjohto/a#x'],
    ['a space', '/tyonjohto/a b'],
  ])('AC1: rejects %s', (_label, value) => {
    expect(safeReturnPath(value)).toBeNull();
  });

  it('AC1: accepts 300 characters and rejects 301', () => {
    expect(safeReturnPath(pathOfLength(300))).toBe(pathOfLength(300));
    expect(safeReturnPath(pathOfLength(301))).toBeNull();
  });

  it('AC1: an encoded %2F%2F in a query value is data and stays allowed', () => {
    const path = '/tyonjohto/kalenteri?x=%2F%2Fevil.example';
    expect(safeReturnPath(path)).toBe(path);
  });
});

describe('AC2: withReturnPath', () => {
  it('AC2: adds ?paluu= to an href without a query', () => {
    expect(withReturnPath('/tyonjohto/varaukset/1', CALENDAR)).toBe(
      `/tyonjohto/varaukset/1?paluu=${encodeURIComponent(CALENDAR)}`,
    );
  });

  it('AC2: adds &paluu= to an href that already has a query', () => {
    expect(withReturnPath('/tyonjohto/pyynnot/1?virhe=conflict', '/tyonjohto/siivoojat')).toBe(
      `/tyonjohto/pyynnot/1?virhe=conflict&paluu=${encodeURIComponent('/tyonjohto/siivoojat')}`,
    );
  });

  it('AC2: returns the href unchanged for null', () => {
    expect(withReturnPath('/tyonjohto/varaukset/1', null)).toBe('/tyonjohto/varaukset/1');
  });

  it('AC2: decoding the paluu value gives the path back exactly, its own query included', () => {
    const href = withReturnPath('/tyonjohto/varaukset/1', CALENDAR);
    const query = new URLSearchParams(href.split('?').slice(1).join('?'));
    expect([...query.keys()]).toEqual([RETURN_PARAM]);
    expect(query.get(RETURN_PARAM)).toBe(CALENDAR);
  });
});

describe('AC3: backLink', () => {
  it.each([['/tyonjohto/kalenteri'], ['/tyonjohto/kalenteri?kuukausi=2026-12'], [CALENDAR]])(
    'AC3: %s goes back to the calendar',
    (path) => {
      expect(backLink(path)).toEqual({ href: path, label: 'Takaisin kalenteriin' });
    },
  );

  // Siivoojat and Tapahtumat got their own labels in the back-links small change.
  it.each([
    ['/tyonjohto/siivoojat', 'Takaisin siivoojiin'],
    ['/tyonjohto/tapahtumat?tyyppi=poikkeukset', 'Takaisin tapahtumiin'],
  ])('%s goes back with its own label', (path, label) => {
    expect(backLink(path)).toEqual({ href: path, label });
  });

  it.each([['/tyonjohto/kalenterit'], ['/tyonjohto/testikalenteri']])(
    'AC3: %s gets the plain "Takaisin"',
    (path) => {
      expect(backLink(path)).toEqual({ href: path, label: 'Takaisin' });
    },
  );

  it('AC3: without a return path it goes to the queue', () => {
    expect(backLink(null)).toEqual({ href: '/tyonjohto', label: 'Takaisin jonoon' });
  });
});
