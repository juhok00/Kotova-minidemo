import type { NextRequest } from 'next/server';
import { updateSession } from '@/shared/supabase/session';

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Skip static assets and images; every page and server action goes through the proxy.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
