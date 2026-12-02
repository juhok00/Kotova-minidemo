import { z } from 'zod';

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Anna sähköpostiosoite.'),
  password: z.string().min(1, 'Anna salasana.'),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type LoginFieldErrors = Partial<Record<keyof LoginInput, string>>;

/** Validates the login form before any call to Supabase Auth. */
export function parseLoginForm(
  formData: FormData,
): { ok: true; data: LoginInput } | { ok: false; fieldErrors: LoginFieldErrors } {
  const result = loginSchema.safeParse({
    email: formData.get('email') ?? '',
    password: formData.get('password') ?? '',
  });
  if (result.success) return { ok: true, data: result.data };

  const fieldErrors: LoginFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as keyof LoginInput;
    fieldErrors[field] ??= issue.message;
  }
  return { ok: false, fieldErrors };
}
