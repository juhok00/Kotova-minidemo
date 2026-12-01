import { connection } from 'next/server';
import { getEnv } from '@/shared/env';
import { checkDatabaseConnection } from '@/shared/supabase/health';

// Temporary home page for the scaffold. Plan 004 replaces it with a redirect to the login page.
export default async function HomePage() {
  await connection(); // render at request time, so the status is always current
  const env = getEnv();
  const status = await checkDatabaseConnection({
    url: env.NEXT_PUBLIC_SUPABASE_URL,
    key: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 py-16">
      <h1 className="text-3xl font-semibold">Siivouksen muutospyynnöt</h1>
      <p className="text-lg text-slate-700">
        Demo, jossa asiakas voi siirtää siivouksen tai muuttaa sen sisältöä, ja työnjohtaja
        näkee parhaat vapaat siivoojat perusteluineen.
      </p>
      <section
        aria-live="polite"
        className={
          status.ok
            ? 'rounded-md border border-green-300 bg-green-50 p-4 text-green-900'
            : 'rounded-md border border-red-300 bg-red-50 p-4 text-red-900'
        }
      >
        {status.ok ? 'Tietokantayhteys toimii.' : status.message}
      </section>
    </main>
  );
}
