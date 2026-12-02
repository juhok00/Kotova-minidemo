import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getEnv } from '@/shared/env';

type CookieToSet = { name: string; value: string; options: CookieOptions };

/** The verified JWT claims of the current user, or null when logged out. */
export type SessionClaims = Record<string, unknown> | null;

/**
 * Refreshes the Supabase auth cookie, as documented for @supabase/ssr, and returns the verified
 * claims. Cookie writes are collected and applied by `respond`, so they reach the browser both on
 * a normal response and on a redirect (otherwise a refreshed session would be lost on redirect).
 */
export async function updateSession(request: NextRequest) {
  const env = getEnv();
  const pendingCookies: CookieToSet[] = [];
  const pendingHeaders: Record<string, string> = {};

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          pendingCookies.push(...cookiesToSet);
          Object.assign(pendingHeaders, headers);
        },
      },
    },
  );

  // A failure (e.g. database down) must not break the page, so the user is treated as logged out.
  let claims: SessionClaims = null;
  try {
    const { data } = await supabase.auth.getClaims();
    claims = (data?.claims as SessionClaims) ?? null;
  } catch {
    claims = null;
  }

  return {
    claims,
    /** Ends the session in this browser (clears the auth cookies on the response). */
    async signOut() {
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch {
        // Ignored: the cookies are cleared locally even if the Auth server is unreachable.
      }
    },
    /** Continues the request, or redirects to `redirectTo`, carrying the refreshed cookies. */
    respond(redirectTo?: string) {
      const response = redirectTo
        ? NextResponse.redirect(new URL(redirectTo, request.url))
        : NextResponse.next({ request });
      pendingCookies.forEach(({ name, value, options }) =>
        response.cookies.set(name, value, options),
      );
      Object.entries(pendingHeaders).forEach(([key, value]) => response.headers.set(key, value));
      return response;
    },
  };
}
