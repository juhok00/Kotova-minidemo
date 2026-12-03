import { createBrowserClient } from '@supabase/ssr';
import { getEnv } from '@/shared/env';

/** Supabase client for Client Components. Acts as the logged-in user. */
export function createSupabaseBrowserClient() {
  const env = getEnv();
  return createBrowserClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
