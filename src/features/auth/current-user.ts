import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/shared/supabase/server';
import { ROLE_HOME, roleFromClaims, type Role } from './roles';
import { LOGIN_PATH } from './routing';

export type CurrentUser = { role: Role; email: string | null; customerId: string | null };

/** The logged-in user from the verified JWT claims, or null. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const claims = (data?.claims as Record<string, unknown> | undefined) ?? null;
  const role = roleFromClaims(claims);
  if (!claims || !role) return null;

  const metadata = claims.app_metadata as Record<string, unknown>;
  const customerId = typeof metadata.customer_id === 'string' ? metadata.customer_id : null;
  const email = typeof claims.email === 'string' ? claims.email : null;
  return { role, email, customerId };
}

/**
 * Page and action guard. The proxy already routes by role; this second check means a routing
 * mistake can never show a page to the wrong role.
 */
export async function requireRole(role: Role): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(LOGIN_PATH);
  if (user.role !== role) redirect(ROLE_HOME[user.role]);
  return user;
}
