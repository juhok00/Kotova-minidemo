// Pure Web Crypto, so the same code runs in the proxy and in server actions.

/** A fixed prefix, so the stored hash is only useful for this demo's cookie. */
const TOKEN_PREFIX = 'kotova-demo:';

/** Hex SHA-256 of the code. The cookie stores this; changing the code invalidates old cookies. */
export async function accessToken(code: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${TOKEN_PREFIX}${code}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Constant-time comparison, so the time taken does not reveal how much of a token matched. */
export function tokensMatch(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}
