-- Plan 014, AC4: reset_demo_if_stale re-seeds only stale demo data (a 'new' request whose
-- booking has started), writes one demo_reset row with the caller as actor, and is not callable
-- by anon.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- Start from fresh data relative to this transaction's now(), whatever the local DB held.
select public.seed_demo(now());

-- A row added after the seed: it survives only while no reset happens.
insert into public.customers (id, name) values ('f1400000-0000-4000-8000-000000000001', 'Lisatty Oy');

create function pg_temp.as_customer() returns void language sql as $$
  select set_config('request.jwt.claims',
    '{"sub":"a0000000-0000-4000-8000-000000000003","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000002"}}',
    true);
$$;
create function pg_temp.as_supervisor() returns void language sql as $$
  select set_config('request.jwt.claims',
    '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
    true);
$$;
-- A booking that started an hour ago at the business site, with a request in the given status.
create function pg_temp.started_booking_with_request(p_booking uuid, p_status text) returns void
language sql as $$
  insert into public.bookings (id, site_id, during, tasks)
  values (p_booking, 'b0000000-0000-4000-8000-000000000002',
          tstzrange(now() - interval '1 hour', now() + interval '1 hour'), array['perussiivous']);
  insert into public.change_requests (booking_id, kind, requested_start)
  values (p_booking, 'move', now() + interval '2 days');
  update public.change_requests set status = p_status where booking_id = p_booking;
$$;

-- AC4: fresh seed, called by a customer: nothing to do.
select pg_temp.as_customer();
set local role authenticated;
select is(public.reset_demo_if_stale(), false, 'AC4: fresh seed returns false (customer)');
reset role;
select ok(exists (select 1 from public.customers where id = 'f1400000-0000-4000-8000-000000000001'),
  'AC4: fresh seed: a row added after the seed survives');
select is((select count(*) from public.audit_log where action = 'demo_reset'), 0::bigint,
  'AC4: fresh seed: no demo_reset row is written');

-- AC4: a started booking whose request is already approved is not stale.
select pg_temp.started_booking_with_request('f1400000-0000-4000-8000-000000000010', 'approved');
select pg_temp.as_supervisor();
set local role authenticated;
select is(public.reset_demo_if_stale(), false,
  'AC4: a started booking with an approved request returns false (supervisor)');
reset role;
select ok(exists (select 1 from public.customers where id = 'f1400000-0000-4000-8000-000000000001'),
  'AC4: approved request: the added row survives');
select is((select count(*) from public.audit_log where action = 'demo_reset'), 0::bigint,
  'AC4: approved request: no demo_reset row is written');

-- AC4: a 'new' request on a started booking is stale; the supervisor's call re-seeds.
select pg_temp.started_booking_with_request('f1400000-0000-4000-8000-000000000011', 'new');
select pg_temp.as_supervisor();
set local role authenticated;
select is(public.reset_demo_if_stale(), true, 'AC4: a new request on a started booking returns true (supervisor)');
reset role;
select ok(not exists (select 1 from public.customers where id = 'f1400000-0000-4000-8000-000000000001')
  and not exists (select 1 from public.bookings
                  where id in ('f1400000-0000-4000-8000-000000000010', 'f1400000-0000-4000-8000-000000000011')),
  'AC4: stale: the data is re-seeded (added rows are gone)');
select ok(not exists (select 1 from public.change_requests r join public.bookings b on b.id = r.booking_id
                      where r.status = 'new' and lower(b.during) <= now()),
  'AC4: stale: after the reset no new request is on a started booking');
select results_eq(
  $$select actor_id from public.audit_log where action = 'demo_reset'$$,
  $$values ('a0000000-0000-4000-8000-000000000001'::uuid)$$,
  'AC4: stale: exactly one demo_reset row with the supervisor as actor');

-- AC4: right after the reset the data is fresh again.
select pg_temp.as_supervisor();
set local role authenticated;
select is(public.reset_demo_if_stale(), false, 'AC4: a second call right after the reset returns false');
reset role;
select is((select count(*) from public.audit_log where action = 'demo_reset'), 1::bigint,
  'AC4: the second call adds no demo_reset row');

-- AC4: a customer can trigger the reset too, and is recorded as the actor.
select pg_temp.started_booking_with_request('f1400000-0000-4000-8000-000000000012', 'new');
select pg_temp.as_customer();
set local role authenticated;
select is(public.reset_demo_if_stale(), true, 'AC4: a customer call on stale data returns true');
reset role;
select results_eq(
  $$select actor_id from public.audit_log where action = 'demo_reset'$$,
  $$values ('a0000000-0000-4000-8000-000000000003'::uuid)$$,
  'AC4: customer reset: exactly one demo_reset row with the customer as actor');
select ok(not exists (select 1 from public.bookings where id = 'f1400000-0000-4000-8000-000000000012'),
  'AC4: customer reset: the stale booking is gone');

-- AC4: anon cannot call it.
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok('select public.reset_demo_if_stale()', '42501', null, 'AC4: anon gets 42501');
reset role;

select * from finish();
rollback;
