import { describe, expect, it } from 'vitest';
import { parseTstzRange } from './ranges';

describe('parseTstzRange', () => {
  it('AC5: parses a tstzrange as PostgREST returns it', () => {
    expect(parseTstzRange('["2026-11-18 07:00:00+00","2026-11-18 10:00:00+00")')).toEqual({
      start: new Date('2026-11-18T07:00:00Z'),
      end: new Date('2026-11-18T10:00:00Z'),
    });
  });

  it('AC5: respects a non-UTC offset', () => {
    expect(parseTstzRange('["2026-11-18 09:00:00+02","2026-11-18 12:00:00+02")').start).toEqual(
      new Date('2026-11-18T07:00:00Z'),
    );
  });

  it('AC5: throws on an unbounded, empty or malformed range', () => {
    expect(() => parseTstzRange('["2026-11-18 07:00:00+00",)')).toThrow();
    expect(() => parseTstzRange('empty')).toThrow();
    expect(() => parseTstzRange('["nonsense","2026-11-18 10:00:00+00")')).toThrow();
  });
});
