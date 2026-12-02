-- AC11: reset_demo restores the demo; the seed functions are not callable from the API.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Drift away from the seed, as postgres.
insert into public.customers (id, name) values ('f6000000-0000-4000-8000-000000000001', 'Ylimaarainen Oy');
insert into public.bookings (id, site_id, during, tasks)
values ('f6000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002',
        tstzrange(now() + interval '50 days', now() + interval '50 days 2 hours'), array['perussiivous']);
update public.change_requests set status = 'approved', decided_at = now()
where id = (select r.id from public.change_requests r join public.bookings b on b.id = r.booking_id
            where b.site_id = 'b0000000-0000-4000-8000-000000000001' and r.kind = 'move');
update auth.users set encrypted_password = extensions.crypt('vaihdettu-salasana', extensions.gen_salt('bf'))
where id = 'a0000000-0000-4000-8000-000000000001';
update auth.users set raw_app_meta_data = '{"provider":"email","providers":["email"],"role":"supervisor"}'
where id = 'a0000000-0000-4000-8000-000000000002';

-- AC11: callers that are not the supervisor.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000003","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000002"}}',
  true);
select throws_ok('select public.reset_demo()', '42501', null, 'AC11: a customer calling reset_demo gets 42501');
select throws_ok('select public.seed_demo(now())', '42501', null, 'AC11: authenticated cannot execute seed_demo');
select throws_ok('select public.ensure_demo_users()', '42501', null, 'AC11: authenticated cannot execute ensure_demo_users');
reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok('select public.seed_demo(now())', '42501', null, 'AC11: anon cannot execute seed_demo');
select throws_ok('select public.ensure_demo_users()', '42501', null, 'AC11: anon cannot execute ensure_demo_users');
reset role;

-- AC11: the supervisor resets the demo.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);
select lives_ok('select public.reset_demo()', 'AC11: the supervisor can call reset_demo');
reset role;

select ok(
  not exists (select 1 from public.customers where id = 'f6000000-0000-4000-8000-000000000001')
  and not exists (select 1 from public.bookings where id = 'f6000000-0000-4000-8000-000000000002'),
  'AC11: rows added after the seed are gone'
);
select results_eq(
  $$select r.kind, s.id, r.status from public.change_requests r
    join public.bookings b on b.id = r.booking_id join public.sites s on s.id = b.site_id
    order by s.id$$,
  $$values ('move'::text, 'b0000000-0000-4000-8000-000000000001'::uuid, 'new'::text),
           ('scope', 'b0000000-0000-4000-8000-000000000002'::uuid, 'new'),
           ('scope', 'b0000000-0000-4000-8000-000000000003'::uuid, 'new'),
           ('scope', 'b0000000-0000-4000-8000-000000000004'::uuid, 'new')$$,
  'AC11: the four scenario requests are back and new'
);
select ok(
  (select encrypted_password = extensions.crypt('demo-tyonjohtaja', encrypted_password)
   from auth.users where id = 'a0000000-0000-4000-8000-000000000001'),
  'AC11: the supervisor demo password is restored'
);
select results_eq(
  $$select raw_app_meta_data->>'role', raw_app_meta_data->>'customer_id' from auth.users
    where id = 'a0000000-0000-4000-8000-000000000002'$$,
  $$values ('customer'::text, 'c0000000-0000-4000-8000-000000000001'::text)$$,
  'AC11: customer 1 app_metadata is restored'
);
select is(
  (select count(*) from public.audit_log where action = 'demo_reset'),
  1::bigint,
  'AC11: one demo_reset audit row is written'
);
select * from finish();
rollback;
