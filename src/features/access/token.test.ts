import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { accessToken, tokensMatch } from './token';

const HEX_64 = /^[0-9a-f]{64}$/;

describe('accessToken', () => {
  it('AC2: is deterministic and 64 lowercase hex characters', async () => {
    const first = await accessToken('kolme satunnaista sanaa');
    expect(first).toMatch(HEX_64);
    expect(await accessToken('kolme satunnaista sanaa')).toBe(first);
  });

  it('AC2: differs for different codes, including case and whitespace', async () => {
    const tokens = await Promise.all(
      ['salasana', 'Salasana', 'salasana ', 'salasanb'].map((code) => accessToken(code)),
    );
    expect(new Set(tokens).size).toBe(tokens.length);
  });

  it('AC2: does not contain the code and is not a plain hash of the code', async () => {
    const code = 'a'.repeat(64);
    const token = await accessToken(code);
    expect(token).not.toBe(code);
    expect(token).not.toContain('aaaaaaaa');
    expect(token).not.toBe(createHash('sha256').update(code).digest('hex'));
  });

  it('AC2: handles empty and unicode codes', async () => {
    const empty = await accessToken('');
    const unicode = await accessToken('pääsykoodi');
    const ascii = await accessToken('paasykoodi');
    expect(empty).toMatch(HEX_64);
    expect(unicode).toMatch(HEX_64);
    expect(unicode).not.toBe(ascii);
    expect(empty).not.toBe(ascii);
  });
});

describe('tokensMatch', () => {
  it('AC2: is true for equal tokens', async () => {
    const token = await accessToken('koodi');
    expect(tokensMatch(token, await accessToken('koodi'))).toBe(true);
  });

  it('AC2: is false when one character differs, first or last', async () => {
    const token = await accessToken('koodi');
    const flip = (char: string) => (char === '0' ? '1' : '0');
    const firstChanged = flip(token[0]) + token.slice(1);
    const lastChanged = token.slice(0, -1) + flip(token[token.length - 1]);
    expect(tokensMatch(token, firstChanged)).toBe(false);
    expect(tokensMatch(token, lastChanged)).toBe(false);
  });

  it('AC2: is false for different lengths, including an empty token', async () => {
    const token = await accessToken('koodi');
    expect(tokensMatch(token, token.slice(0, -1))).toBe(false);
    expect(tokensMatch(token, `${token}0`)).toBe(false);
    expect(tokensMatch('', token)).toBe(false);
    expect(tokensMatch(token, '')).toBe(false);
  });
});
