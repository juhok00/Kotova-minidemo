import { NextResponse, type NextRequest } from 'next/server';
// Imported from the modules, not the feature indexes: the indexes also export server actions and
// components, which do not belong in the proxy bundle.
import { ACCESS_COOKIE, accessRedirect, isAccessPath } from '@/features/access/gate';
import { accessToken, tokensMatch } from '@/features/access/token';
import { authStateFromClaims, resolveRoute } from '@/features/auth/routing';
import { getAccessCode } from '@/shared/env';
import { updateSession } from '@/shared/supabase/session';

/** True when no access code is configured, or the browser has the cookie for the current code. */
async function hasDemoAccess(request: NextRequest, code: string): Promise<boolean> {
  const cookie = request.cookies.get(ACCESS_COOKIE)?.value;
  return cookie !== undefined && tokensMatch(cookie, await accessToken(code));
}

export async function proxy(request: NextRequest) {
  // The access gate comes first: without the code nothing else of the app is reachable.
  const code = getAccessCode();
  const onAccessPage = isAccessPath(request.nextUrl.pathname);
  if (!code) {
    // Gate off (local development): the access page has nothing to do.
    if (onAccessPage) return NextResponse.redirect(new URL('/', request.url));
  } else {
    const gate = accessRedirect(request.nextUrl.pathname, await hasDemoAccess(request, code));
    if (gate) return NextResponse.redirect(new URL(gate, request.url));
    // The access page is shown before login, so it skips the role routing below.
    if (onAccessPage) return NextResponse.next();
  }

  const session = await updateSession(request);
  const auth = authStateFromClaims(session.claims);
  const redirectTo = resolveRoute(request.nextUrl.pathname, auth);

  // A logged-in user without a usable role cannot do anything in the app: end that session on
  // every path, the login page included.
  if (auth === 'unknown_role') await session.signOut();

  return session.respond(redirectTo ?? undefined);
}

export const config = {
  // Skip static assets and images; every page and server action goes through the proxy.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
