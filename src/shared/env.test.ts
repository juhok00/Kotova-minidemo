import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const URL_NAME = 'NEXT_PUBLIC_SUPABASE_URL';
const KEY_NAME = 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY';

const valid = {
  [URL_NAME]: 'http://127.0.0.1:55321',
  [KEY_NAME]: 'sb_publishable_test',
};

describe('parseEnv', () => {
  it('AC6: accepts a valid URL and key and returns them', () => {
    expect(parseEnv(valid)).toEqual(valid);
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['malformed', 'not-a-url'],
  ])('AC6: throws naming the URL variable when the URL is %s', (_label, value) => {
    expect(() => parseEnv({ ...valid, [URL_NAME]: value })).toThrow(URL_NAME);
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
  ])('AC6: throws naming the key variable when the key is %s', (_label, value) => {
    expect(() => parseEnv({ ...valid, [KEY_NAME]: value })).toThrow(KEY_NAME);
  });

  it('AC6 edge: names both variables when both are missing', () => {
    expect(() => parseEnv({})).toThrow(
      new RegExp(`${URL_NAME}.*${KEY_NAME}|${KEY_NAME}.*${URL_NAME}`),
    );
  });
});
