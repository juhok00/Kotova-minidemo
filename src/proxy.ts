import type { NextRequest } from 'next/server';
// Imported from the module, not the feature index: the index also exports server actions and
// components, which do not belong in the proxy bundle.
import { authStateFromClaims, resolveRoute, ROLE_ERROR_PATH } from '@/features/auth/routing';
import { updateSession } from '@/shared/supabase/session';

export async function proxy(request: NextRequest) {
  const session = await updateSession(request);
  const redirectTo = resolveRoute(request.nextUrl.pathname, authStateFromClaims(session.claims));

  // A logged-in user without a usable role cannot do anything in the app: end that session.
  if (redirectTo === ROLE_ERROR_PATH) await session.signOut();

  return session.respond(redirectTo ?? undefined);
}

export const config = {
  // Skip static assets and images; every page and server action goes through the proxy.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
