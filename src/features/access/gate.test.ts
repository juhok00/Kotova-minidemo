import { describe, expect, it } from 'vitest';
import { accessRedirect, isAccessPath } from './gate';

const APP_PATHS = ['/', '/kirjaudu', '/asiakas', '/tyonjohto', '/tyonjohto/pyynnot/abc-123'];

describe('accessRedirect', () => {
  it('AC1: without access every app path redirects to /paasy', () => {
    for (const path of APP_PATHS) {
      expect(accessRedirect(path, false)).toBe('/paasy');
    }
  });

  it('AC1: without access the access page itself is not redirected (no loop)', () => {
    expect(accessRedirect('/paasy', false)).toBeNull();
    expect(accessRedirect('/paasy/', false)).toBeNull();
  });

  it('AC1: with access the access page redirects to /', () => {
    expect(accessRedirect('/paasy', true)).toBe('/');
    expect(accessRedirect('/paasy/', true)).toBe('/');
  });

  it('AC1: with access app paths continue without a redirect', () => {
    for (const path of APP_PATHS) {
      expect(accessRedirect(path, true)).toBeNull();
    }
  });

  it('AC1: paths that only start with /paasy are not the access page', () => {
    for (const path of ['/paasyX', '/paasy-foo', '/paasy/x']) {
      expect(accessRedirect(path, false)).toBe('/paasy');
      expect(accessRedirect(path, true)).toBeNull();
    }
  });
});

describe('isAccessPath', () => {
  it('AC1: matches /paasy with or without a trailing slash only', () => {
    expect(isAccessPath('/paasy')).toBe(true);
    expect(isAccessPath('/paasy/')).toBe(true);
    for (const path of ['/', '/paasyX', '/paasy/x', '/kirjaudu', '']) {
      expect(isAccessPath(path)).toBe(false);
    }
  });
});
