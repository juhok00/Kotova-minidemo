import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getEnv } from '@/shared/env';

/**
 * Refreshes the Supabase auth cookie on every request, as documented for @supabase/ssr.
 * Role-based routing is added on top of this in plan 004.
 */
export async function updateSession(request: NextRequest) {
  const env = getEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Validates and, if needed, refreshes the session. A failure (e.g. database down)
  // must not break the page, so the user is simply treated as logged out.
  try {
    await supabase.auth.getClaims();
  } catch {
    // Intentionally ignored: pages decide what a missing session means.
  }

  return response;
}
