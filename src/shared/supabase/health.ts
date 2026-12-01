export type ConnectionStatus = { ok: true } | { ok: false; message: string };

type HealthCheckInput = {
  url: string;
  key: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
};

const START_HINT = 'Käynnistä paikallinen Supabase komennolla npx supabase start.';

/**
 * Checks that the Supabase API answers, using the Auth health endpoint
 * (works before any table exists). Never throws: the page shows the message instead.
 */
export async function checkDatabaseConnection({
  url,
  key,
  fetchFn = fetch,
  timeoutMs = 3000,
}: HealthCheckInput): Promise<ConnectionStatus> {
  try {
    const response = await fetchFn(new URL('/auth/v1/health', url), {
      headers: { apikey: key },
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.ok) return { ok: true };
    return {
      ok: false,
      message: `Tietokantaan ei saada yhteyttä: palvelin vastasi virheellä ${response.status}. ${START_HINT}`,
    };
  } catch {
    return {
      ok: false,
      message: `Tietokantaan ei saada yhteyttä: palvelin ei vastaa. ${START_HINT}`,
    };
  }
}
