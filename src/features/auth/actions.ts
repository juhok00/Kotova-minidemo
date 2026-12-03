'use server';

import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/shared/supabase/server';
import { AUTO_RESET_PARAM, ROLE_HOME, roleFromClaims } from './roles';
import { LOGIN_PATH } from './routing';
import { parseLoginForm, type LoginFieldErrors } from './schemas';

export type SignInState = {
  email: string;
  fieldErrors: LoginFieldErrors;
  error: string | null;
};

export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get('email') ?? '');
  const parsed = parseLoginForm(formData);
  if (!parsed.ok) return { email, fieldErrors: parsed.fieldErrors, error: null };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    // The same message for every failure, so the form does not reveal which emails exist.
    return { email, fieldErrors: {}, error: 'Väärä sähköposti tai salasana.' };
  }

  const role = roleFromClaims({ app_metadata: data.user.app_metadata });
  if (!role) {
    await supabase.auth.signOut({ scope: 'local' });
    return { email, fieldErrors: {}, error: 'Käyttäjätunnuksella ei ole roolia tässä demossa.' };
  }

  const wasReset = await resetDemoIfStale(supabase);
  // The home page tells the visitor why earlier changes are gone.
  redirect(wasReset ? `${ROLE_HOME[role]}?${AUTO_RESET_PARAM}=1` : ROLE_HOME[role]);
}

/**
 * BUG-003: re-seeds the demo when its scenarios have gone stale (the check is in the database).
 * A failure only means the old data stays, so it never blocks the login.
 */
async function resetDemoIfStale(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
): Promise<boolean> {
  const { data, error } = await supabase.rpc('reset_demo_if_stale');
  if (error) console.error('reset_demo_if_stale failed:', error.message);
  return data === true;
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: 'local' });
  redirect(LOGIN_PATH);
}
