import { ROLE_HOME, roleFromClaims, type Role } from './roles';

export const LOGIN_PATH = '/kirjaudu';
export const ROLE_ERROR_PATH = '/kirjaudu?virhe=rooli';

/** Who is asking: nobody, a user with a known role, or a user whose role is missing or unknown. */
export type AuthState = 'anonymous' | 'unknown_role' | Role;

const SECTION_ROLES: ReadonlyArray<{ base: string; role: Role }> = [
  { base: '/asiakas', role: 'customer' },
  { base: '/tyonjohto', role: 'supervisor' },
];

function normalize(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

/** True for the section itself and paths under it, not for '/asiakasX'. */
function isInSection(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

/**
 * Role routing for the proxy. Returns the path to redirect to, or null to let the request through.
 * This is an optimistic check only: pages check the role again and RLS filters every query.
 */
export function resolveRoute(pathname: string, auth: AuthState): string | null {
  const path = normalize(pathname);

  if (auth === 'anonymous') return path === LOGIN_PATH ? null : LOGIN_PATH;
  if (auth === 'unknown_role') return path === LOGIN_PATH ? null : ROLE_ERROR_PATH;

  const home = ROLE_HOME[auth];
  if (path === '/' || path === LOGIN_PATH) return home;

  const section = SECTION_ROLES.find(({ base }) => isInSection(path, base));
  if (section && section.role !== auth) return home;

  return null;
}

/** Maps the verified JWT claims (null when logged out) to the routing state. */
export function authStateFromClaims(claims: Record<string, unknown> | null): AuthState {
  if (claims === null) return 'anonymous';
  return roleFromClaims(claims) ?? 'unknown_role';
}
