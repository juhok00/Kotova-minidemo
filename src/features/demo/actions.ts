'use server';

import { redirect } from 'next/navigation';
import { requireRole } from '@/features/auth';
import { createSupabaseServerClient } from '@/shared/supabase/server';

/** Restores the seeded demo data around the current time (reset_demo checks the role too). */
export async function resetDemo(): Promise<void> {
  await requireRole('supervisor');
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc('reset_demo');
  redirect(error ? '/tyonjohto?virhe=palautus' : '/tyonjohto?palautettu=1');
}
