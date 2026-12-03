/**
 * A supervisor page that links to a detail page can pass its own URL as `?paluu=`, so the detail
 * page can link back to it. The value comes from the URL or a form, so it is validated against a
 * strict whitelist: only same-site paths under /tyonjohto/, built from the characters our own
 * URLs use. That makes it impossible to turn the back link into an open redirect.
 */

/** Query parameter that carries the return path. */
export const RETURN_PARAM = 'paluu';

const MAX_RETURN_PATH_LENGTH = 300;

// No '.' in the path part, so '..' segments cannot pass; no ':' or '\', so no other origin.
const RETURN_PATH_PATTERN = /^\/tyonjohto\/[A-Za-z0-9/_-]*(\?[A-Za-z0-9=&%._-]*)?$/;

/** Back link texts for the list pages that pass themselves as the return path. */
const BACK_LABELS: Readonly<Record<string, string>> = {
  '/tyonjohto/kalenteri': 'Takaisin kalenteriin',
  '/tyonjohto/siivoojat': 'Takaisin siivoojiin',
  '/tyonjohto/tapahtumat': 'Takaisin tapahtumiin',
};

/** The value when it is a safe path under /tyonjohto/, otherwise null. */
export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (value.length > MAX_RETURN_PATH_LENGTH) return null;
  if (!RETURN_PATH_PATTERN.test(value)) return null;
  // '//' would make the browser read the rest as another host in some contexts.
  if (value.includes('//')) return null;
  return value;
}

/** `href` with `paluu=<returnPath>` added, or `href` unchanged when there is no return path. */
export function withReturnPath(href: string, returnPath: string | null): string {
  if (!returnPath) return href;
  const separator = href.includes('?') ? '&' : '?';
  return `${href}${separator}${RETURN_PARAM}=${encodeURIComponent(returnPath)}`;
}

/** Where the back link goes and what it says. Without a return path it goes to the queue. */
export function backLink(returnPath: string | null): { href: string; label: string } {
  if (!returnPath) return { href: '/tyonjohto', label: 'Takaisin jonoon' };
  return {
    href: returnPath,
    label: BACK_LABELS[returnPath.split('?')[0]] ?? 'Takaisin',
  };
}
