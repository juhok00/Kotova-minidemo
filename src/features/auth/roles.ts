export const ROLES = ['supervisor', 'customer'] as const;
export type Role = (typeof ROLES)[number];

/** Where each role lands after login. */
/** Query parameter on the home page after the login re-seeded stale demo data (BUG-003). */
export const AUTO_RESET_PARAM = 'automaattinen';
export const AUTO_RESET_NOTICE =
  'Demodata palautettiin automaattisesti, koska esimerkkitilanteet olivat vanhentuneet.';

export const ROLE_HOME: Readonly<Record<Role, string>> = {
  supervisor: '/tyonjohto',
  customer: '/asiakas',
};

/**
 * The role from `app_metadata.role` in the verified JWT claims. Users cannot edit app_metadata,
 * so this is the same value the RLS helpers read. Null when missing or unknown.
 */
export function roleFromClaims(claims: Record<string, unknown> | null): Role | null {
  const metadata = claims?.app_metadata;
  if (typeof metadata !== 'object' || metadata === null) return null;
  const role = (metadata as Record<string, unknown>).role;
  return ROLES.find((known) => known === role) ?? null;
}
