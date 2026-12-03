-- AC3, AC4, AC5: who can read which rows of the domain tables.
begin;
create extension if not exists pgtap with schema extensions;
select plan(51);

-- Ground truth, read as postgres (RLS bypassed): which customer owns which row.
create temp table owner_map as
          select 'customers'::text as tbl, id, id as customer_id from public.customers
union all select 'sites', id, customer_id from public.sites
union all select 'bookings', b.id, s.customer_id from public.bookings b join public.sites s on s.id = b.site_id
union all select 'change_requests', id, customer_id from public.change_requests;

create temp table true_counts as
select t as tbl, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', t), false, true, '')))[1]::text::bigint as n
from unnest(array['customers', 'sites', 'workers', 'worker_availability', 'reserve_slots', 'absences',
                  'bookings', 'shifts', 'change_requests', 'audit_log']) as t;

grant select on owner_map, true_counts to anon, authenticated;

-- Row count of a public table as the current role (security invoker).
create function pg_temp.visible_rows(p_table text) returns bigint
language plpgsql as $$
declare n bigint;
begin
  execute format('select count(*) from public.%I', p_table) into n;
  return n;
end $$;
grant execute on function pg_temp.visible_rows(text) to anon, authenticated;

select ok(
  (select bool_and(n > 0) from (
     select customer_id, tbl, count(*) as n from owner_map group by customer_id, tbl) x)
  -- 2 business customers and 8 households since plan 011.
  and (select count(distinct customer_id) from owner_map) = 10
  and (select bool_and(n > 0) from true_counts),
  'fixture: the seed has rows for every customer it owns and rows in every table'
);

-- AC3: anon has no access at all.
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok(
  format('select count(*) from public.%I', t), '42501', null,
  format('AC3: anon cannot read %s', t)
)
from unnest(array['customers', 'sites', 'workers', 'worker_availability', 'reserve_slots', 'absences',
                  'bookings', 'shifts', 'change_requests', 'audit_log']) as t;

reset role;

-- AC4: customer 1 sees only its own rows.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000001"}}',
  true);

select set_eq(
  format('select id from public.%I', t),
  format('select id from owner_map where tbl = %L and customer_id = %L', t, 'c0000000-0000-4000-8000-000000000001'),
  format('AC4: customer 1 sees exactly its own %s', t)
)
from unnest(array['customers', 'sites', 'bookings', 'change_requests']) as t;

select is(pg_temp.visible_rows(t), 0::bigint, format('AC4: customer 1 gets 0 rows from %s', t))
from unnest(array['workers', 'worker_availability', 'reserve_slots', 'absences', 'shifts', 'audit_log']) as t;

-- AC4: customer 2, the other way round.
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000003","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000002"}}',
  true);

select set_eq(
  format('select id from public.%I', t),
  format('select id from owner_map where tbl = %L and customer_id = %L', t, 'c0000000-0000-4000-8000-000000000002'),
  format('AC4: customer 2 sees exactly its own %s', t)
)
from unnest(array['customers', 'sites', 'bookings', 'change_requests']) as t;

select is(pg_temp.visible_rows(t), 0::bigint, format('AC4: customer 2 gets 0 rows from %s', t))
from unnest(array['workers', 'worker_availability', 'reserve_slots', 'absences', 'shifts', 'audit_log']) as t;

-- Edge: a signed-in user with no role and no customer sees nothing.
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000009","role":"authenticated"}', true);

select is(pg_temp.visible_rows(t), 0::bigint, format('AC4 edge: a user without app_metadata gets 0 rows from %s', t))
from unnest(array['customers', 'sites', 'workers', 'worker_availability', 'reserve_slots', 'absences',
                  'bookings', 'shifts', 'change_requests', 'audit_log']) as t;

-- AC5: the supervisor sees every row.
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);

select is(pg_temp.visible_rows(tc.tbl), tc.n, format('AC5: supervisor reads all %s rows of %s', tc.n, tc.tbl))
from true_counts tc;

reset role;

select * from finish();
rollback;
