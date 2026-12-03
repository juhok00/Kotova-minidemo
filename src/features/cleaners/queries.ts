import { createSupabaseServerClient } from '@/shared/supabase/server';

/**
 * How many regular visits each cleaner has, by worker id. Supervisor only: RLS hides
 * regular_visits from customers.
 */
export async function getRegularVisitCounts(): Promise<Map<string, number>> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from('regular_visits').select('worker_id');
  if (error) throw new Error(`Could not load regular visits: ${error.message}`);
  const counts = new Map<string, number>();
  for (const row of data) counts.set(row.worker_id, (counts.get(row.worker_id) ?? 0) + 1);
  return counts;
}
