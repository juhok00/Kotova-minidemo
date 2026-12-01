import { describe, expect, it } from 'vitest';
import { checkDatabaseConnection } from './health';

const URL_BASE = 'http://127.0.0.1:55321';
const KEY = 'test-publishable-key';
const FINNISH_PREFIX = 'Tietokantaan ei saada yhteyttä';

type FetchCall = { url: string; init: RequestInit | undefined };

function fakeFetch(respond: (call: FetchCall) => Promise<Response>) {
  const calls: FetchCall[] = [];
  const fetchFn = ((input: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: String(input), init };
    calls.push(call);
    return respond(call);
  }) as typeof fetch;
  return { fetchFn, calls };
}

function respondWith(status: number) {
  return fakeFetch(async () => new Response(null, { status }));
}

function expectFinnishFailure(result: Awaited<ReturnType<typeof checkDatabaseConnection>>) {
  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect(result.message.startsWith(FINNISH_PREFIX)).toBe(true);
}

describe('checkDatabaseConnection', () => {
  it('AC5: returns { ok: true } for a 200 response', async () => {
    const { fetchFn } = respondWith(200);

    await expect(checkDatabaseConnection({ url: URL_BASE, key: KEY, fetchFn })).resolves.toEqual({
      ok: true,
    });
  });

  it('AC5: requests the Auth health endpoint with the key as the apikey header', async () => {
    const { fetchFn, calls } = respondWith(200);

    await checkDatabaseConnection({ url: URL_BASE, key: KEY, fetchFn });

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${URL_BASE}/auth/v1/health`);
    expect(new Headers(calls[0].init?.headers).get('apikey')).toBe(KEY);
    expect(calls[0].init?.method ?? 'GET').toBe('GET');
  });

  it('AC5: returns a Finnish failure message for a 500 response', async () => {
    const { fetchFn } = respondWith(500);

    expectFinnishFailure(await checkDatabaseConnection({ url: URL_BASE, key: KEY, fetchFn }));
  });

  it('AC5: returns a Finnish failure message for a 401 response (wrong key)', async () => {
    const { fetchFn } = respondWith(401);

    expectFinnishFailure(await checkDatabaseConnection({ url: URL_BASE, key: KEY, fetchFn }));
  });

  it('AC5: does not throw when fetch rejects, and hints to start Supabase', async () => {
    const { fetchFn } = fakeFetch(() => Promise.reject(new TypeError('fetch failed')));

    const result = await checkDatabaseConnection({ url: URL_BASE, key: KEY, fetchFn });

    expectFinnishFailure(result);
    if (!result.ok) expect(result.message).toContain('npx supabase start');
  });

  it('AC5 edge: resolves to a failure after timeoutMs when the server never answers', async () => {
    // Behaves like a real fetch that hangs: it only settles when the request is aborted.
    const { fetchFn } = fakeFetch(
      ({ init }) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );

    const result = await checkDatabaseConnection({
      url: URL_BASE,
      key: KEY,
      fetchFn,
      timeoutMs: 20,
    });

    expectFinnishFailure(result);
  });
});
