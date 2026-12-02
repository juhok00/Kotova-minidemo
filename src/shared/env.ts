import { z } from 'zod';

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Validates the Supabase settings and fails fast with the variable name,
 * so a missing `.env.local` does not surface later as a vague Supabase error.
 */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(
      `Missing or invalid environment variable(s): ${names.join(', ')}. ` +
        'Copy .env.example to .env.local and fill in the values from `npx supabase status`.',
    );
  }
  return result.data;
}

/**
 * Next.js only inlines NEXT_PUBLIC_* variables that are referenced literally,
 * so they are listed one by one instead of passing `process.env` as a whole.
 */
export function getEnv(): Env {
  return parseEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}

/**
 * The demo access code (server only, never NEXT_PUBLIC_). Null when not set or blank: the access
 * gate is then off, so local development and tests work without it.
 */
export function getAccessCode(): string | null {
  const code = process.env.DEMO_ACCESS_CODE?.trim();
  return code ? code : null;
}
