/** The page that asks for the demo access code. */
export const ACCESS_PATH = '/paasy';
/** Holds a hash of the access code, never the code itself. */
export const ACCESS_COOKIE = 'demo_access';
export const ACCESS_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

function normalize(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

export function isAccessPath(pathname: string): boolean {
  return normalize(pathname) === ACCESS_PATH;
}

/**
 * The access gate in front of the whole app, used when an access code is configured. Returns
 * where to redirect, or null to continue.
 */
export function accessRedirect(pathname: string, hasAccess: boolean): string | null {
  const onAccessPage = isAccessPath(pathname);
  if (!hasAccess) return onAccessPage ? null : ACCESS_PATH;
  return onAccessPage ? '/' : null;
}
