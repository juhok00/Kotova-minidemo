'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { LOGIN_PATH } from '@/features/auth';
import { getAccessCode } from '@/shared/env';
import { ACCESS_COOKIE, ACCESS_MAX_AGE_SECONDS } from './gate';
import { accessToken, tokensMatch } from './token';

export type AccessFormState = { error: string | null };

/** Checks the typed access code; on success remembers it in this browser for 30 days. */
export async function submitAccessCode(
  _previous: AccessFormState,
  formData: FormData,
): Promise<AccessFormState> {
  const expected = getAccessCode();
  if (!expected) redirect('/');

  const typed = formData.get('code');
  const code = typeof typed === 'string' ? typed.trim() : '';
  const [typedToken, expectedToken] = await Promise.all([accessToken(code), accessToken(expected)]);
  if (!code || !tokensMatch(typedToken, expectedToken)) {
    return { error: 'Väärä pääsykoodi.' };
  }

  (await cookies()).set(ACCESS_COOKIE, expectedToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: ACCESS_MAX_AGE_SECONDS,
  });
  // Straight to the login page: a redirect to '/' would be redirected again by the proxy inside
  // the action response, and the address bar would stay at '/' (BUG-004).
  redirect(LOGIN_PATH);
}
