'use server';

import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/shared/supabase/server';
import { ROLE_HOME, roleFromClaims } from './roles';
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

  redirect(ROLE_HOME[role]);
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: 'local' });
  redirect(LOGIN_PATH);
}
