-- Plan 013: proposing times (propose_slots, choose_slot, decline_slots), the customer's view of
-- offers and the regular cleaner's first name, skip requests (approve_skip) and changing a
-- regular visit's cleaner (reassign_regular_visit).
begin;
create extension if not exists pgtap with schema extensions;
select plan(72);

-- Seeded data used here: Liisa Virtanen (customer c3, demo user "Kotiasiakas") has the home
-- b...08 with a weekly regular visit by Maija Korhonen (worker e...11). Ville (e...12) is another
-- home cleaner. Customer c1 is a business with the office site b...02.
-- Fixtures are 60 days ahead (Helsinki midnight), after the last seeded booking (+42 days).
create temp table fx as
select ((now() at time zone 'Europe/Helsinki')::date + 60)::timestamp at time zone 'Europe/Helsinki' as day0,
       (select id from public.regular_visits
        where site_id = 'b0000000-0000-4000-8000-000000000008'
        order by starts_on, id limit 1) as visit_id;

create temp table res (name text primary key, r jsonb);
grant select, insert on res to authenticated;
grant select on fx to authenticated;

-- Bookings. B1 to B5: one-off home bookings with a move request each. B6: one-off home booking
-- (no request). B7: business booking. R1 to R7: generated from Liisa's regular visit.
insert into public.bookings (id, site_id, during, tasks, service, regular_visit_id)
select v.id::uuid, v.site::uuid, tstzrange(day0 + v.s, day0 + v.s + interval '3 hours'),
       array['perussiivous'], v.service, case when v.regular then fx.visit_id end
from fx, (values
  ('d1300000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000008', interval '10 hours', 'kertasiivous', false),
  ('d1300000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000008', interval '1 day 10 hours', 'kertasiivous', false),
  ('d1300000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000008', interval '2 days 10 hours', 'kertasiivous', false),
  ('d1300000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000008', interval '3 days 10 hours', 'kertasiivous', false),
  ('d1300000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000008', interval '4 days 10 hours', 'kertasiivous', false),
  ('d1300000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000008', interval '5 days 10 hours', 'kertasiivous', false),
  ('d1300000-0000-4000-8000-000000000007', 'b0000000-0000-4000-8000-000000000002', interval '5 days 10 hours', 'toimitilasiivous', false),
  -- Regular-visit bookings: R1 to skip, R2 for the bad skip insert, R3 before the reassign
  -- date, R4 and R5 to move, R6 blocked for Ville, R7 not listed.
  ('d1300000-0000-4000-8000-000000000011', 'b0000000-0000-4000-8000-000000000008', interval '6 days 9 hours', 'kotisiivous', true),
  ('d1300000-0000-4000-8000-000000000012', 'b0000000-0000-4000-8000-000000000008', interval '7 days 9 hours', 'kotisiivous', true),
  ('d1300000-0000-4000-8000-000000000013', 'b0000000-0000-4000-8000-000000000008', interval '13 days 9 hours', 'kotisiivous', true),
  ('d1300000-0000-4000-8000-000000000014', 'b0000000-0000-4000-8000-000000000008', interval '14 days 9 hours', 'kotisiivous', true),
  ('d1300000-0000-4000-8000-000000000015', 'b0000000-0000-4000-8000-000000000008', interval '21 days 9 hours', 'kotisiivous', true),
  ('d1300000-0000-4000-8000-000000000016', 'b0000000-0000-4000-8000-000000000008', interval '28 days 9 hours', 'kotisiivous', true),
  ('d1300000-0000-4000-8000-000000000017', 'b0000000-0000-4000-8000-000000000008', interval '35 days 9 hours', 'kotisiivous', true)
) as v(id, site, s, service, regular);

-- A regular-visit booking that started an hour ago (no shift, so it cannot clash with the seed).
insert into public.bookings (id, site_id, during, tasks, service, regular_visit_id)
select 'd1300000-0000-4000-8000-000000000018', 'b0000000-0000-4000-8000-000000000008',
       tstzrange(now() - interval '1 hour', now() + interval '2 hours'), array['perussiivous'],
       'kotisiivous', fx.visit_id
from fx;

-- Maija holds every fixture booking except the business one (B7) and the started one.
insert into public.shifts (worker_id, booking_id, during)
select 'e0000000-0000-4000-8000-000000000011', b.id, b.during
from public.bookings b
where b.id::text like 'd1300000-%'
  and b.id not in ('d1300000-0000-4000-8000-000000000007', 'd1300000-0000-4000-8000-000000000018');

-- Ville's own work that blocks R6 (a booking at the business site, 11.00 to 12.00 that day).
insert into public.bookings (id, site_id, during, tasks)
select 'd1300000-0000-4000-8000-000000000020', 'b0000000-0000-4000-8000-000000000002',
       tstzrange(day0 + interval '28 days 11 hours', day0 + interval '28 days 12 hours'), array['perussiivous']
from fx;
insert into public.shifts (worker_id, booking_id, during)
select 'e0000000-0000-4000-8000-000000000012', id, during
from public.bookings where id = 'd1300000-0000-4000-8000-000000000020';

-- Move requests Q1 to Q5 on B1 to B5 (inserted as postgres; the trigger fills customer_id), and
-- a skip request Q8 on the started regular booking.
insert into public.change_requests (id, booking_id, kind, requested_start)
select v.id::uuid, v.bid::uuid, 'move', day0 + v.st
from fx, (values
  ('d1310000-0000-4000-8000-000000000001', 'd1300000-0000-4000-8000-000000000001', interval '1 day 14 hours'),
  ('d1310000-0000-4000-8000-000000000002', 'd1300000-0000-4000-8000-000000000002', interval '2 days 14 hours'),
  ('d1310000-0000-4000-8000-000000000003', 'd1300000-0000-4000-8000-000000000003', interval '3 days 14 hours'),
  ('d1310000-0000-4000-8000-000000000004', 'd1300000-0000-4000-8000-000000000004', interval '4 days 14 hours'),
  ('d1310000-0000-4000-8000-000000000005', 'd1300000-0000-4000-8000-000000000005', interval '5 days 14 hours')
) as v(id, bid, st);
insert into public.change_requests (id, booking_id, kind)
values ('d1310000-0000-4000-8000-000000000008', 'd1300000-0000-4000-8000-000000000018', 'skip');

-- Offered slots, built from day0 (start offset, worker, is_regular).
create function pg_temp.slots(p_day0 timestamptz, p_items text[][]) returns jsonb
language sql as $$
  select jsonb_agg(jsonb_build_object(
    'start', p_day0 + p_items[n][1]::interval,
    'end', p_day0 + p_items[n][1]::interval + interval '3 hours',
    'worker_id', p_items[n][2],
    'is_regular', p_items[n][3]::boolean) order by n)
  from generate_subscripts(p_items, 1) n
$$;
grant execute on function pg_temp.slots(timestamptz, text[][]) to authenticated;

-- =============================================================================================
-- AC6: propose_slots
-- =============================================================================================
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000004","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000003"}}',
  true);
select throws_ok(
  $$select public.propose_slots('d1310000-0000-4000-8000-000000000001',
    pg_temp.slots((select day0 from fx), array[['1 day 10 hours', 'e0000000-0000-4000-8000-000000000011', 'true']]))$$,
  '42501', null, 'AC6: a customer cannot propose times');

select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);

-- Q1: two slots, Maija's (regular) and Ville's.
insert into res select 'q1', public.propose_slots('d1310000-0000-4000-8000-000000000001',
  pg_temp.slots(day0, array[
    ['1 day 10 hours', 'e0000000-0000-4000-8000-000000000011', 'true'],
    ['1 day 14 hours', 'e0000000-0000-4000-8000-000000000012', 'false']])) from fx;
-- Q2: invalid proposals.
insert into res select 'q2_zero', public.propose_slots('d1310000-0000-4000-8000-000000000002', '[]'::jsonb);
insert into res select 'q2_four', public.propose_slots('d1310000-0000-4000-8000-000000000002',
  pg_temp.slots(day0, array[
    ['2 days 8 hours', 'e0000000-0000-4000-8000-000000000012', 'false'],
    ['2 days 9 hours', 'e0000000-0000-4000-8000-000000000012', 'false'],
    ['2 days 10 hours', 'e0000000-0000-4000-8000-000000000012', 'false'],
    ['2 days 11 hours', 'e0000000-0000-4000-8000-000000000012', 'false']])) from fx;
insert into res select 'q2_past', public.propose_slots('d1310000-0000-4000-8000-000000000002',
  jsonb_build_array(jsonb_build_object('start', now() - interval '3 hours', 'end', now(),
    'worker_id', 'e0000000-0000-4000-8000-000000000012', 'is_regular', false)));
insert into res select 'q1_again', public.propose_slots('d1310000-0000-4000-8000-000000000001',
  pg_temp.slots(day0, array[['1 day 16 hours', 'e0000000-0000-4000-8000-000000000012', 'false']])) from fx;
insert into res select 'skip_kind', public.propose_slots('d1310000-0000-4000-8000-000000000008',
  pg_temp.slots(day0, array[['1 day 16 hours', 'e0000000-0000-4000-8000-000000000012', 'false']])) from fx;
reset role;

select is((select r from res where name = 'q1'), '{"ok": true}'::jsonb, 'AC6: proposing 2 slots succeeds');
select is((select status from public.change_requests where id = 'd1310000-0000-4000-8000-000000000001'),
  'awaiting_customer', 'AC6: the request awaits the customer');
select set_eq(
  $$select lower(during), worker_id, is_regular from public.slot_offers
    where request_id = 'd1310000-0000-4000-8000-000000000001'$$,
  $$select day0 + interval '1 day 10 hours' as s, 'e0000000-0000-4000-8000-000000000011'::uuid as w, true as r from fx
    union all
    select day0 + interval '1 day 14 hours', 'e0000000-0000-4000-8000-000000000012'::uuid, false from fx$$,
  'AC6: both offers are stored with their cleaner and regular flag');
select is((select count(*) from public.audit_log
           where action = 'proposed' and request_id = 'd1310000-0000-4000-8000-000000000001'),
  1::bigint, 'AC6: one proposed audit row');
select is((select r->>'error' from res where name = 'q2_zero'), 'invalid_slots', 'AC6: 0 slots is refused');
select is((select r->>'error' from res where name = 'q2_four'), 'invalid_slots', 'AC6: 4 slots is refused');
select is((select r->>'error' from res where name = 'q2_past'), 'invalid_slots', 'AC6: a past slot is refused');
select is((select r->>'error' from res where name = 'q1_again'), 'request_not_open',
  'AC6: a request that is not new is refused');
select is((select r->>'error' from res where name = 'skip_kind'), 'wrong_kind', 'AC6: a skip request is refused');
select ok(
  (select status from public.change_requests where id = 'd1310000-0000-4000-8000-000000000002') = 'new'
  and (select status from public.change_requests where id = 'd1310000-0000-4000-8000-000000000008') = 'new'
  and not exists (select 1 from public.slot_offers
                  where request_id in ('d1310000-0000-4000-8000-000000000002',
                                       'd1310000-0000-4000-8000-000000000008'))
  and not exists (select 1 from public.audit_log where action = 'proposed'
                  and request_id in ('d1310000-0000-4000-8000-000000000002',
                                     'd1310000-0000-4000-8000-000000000008')),
  'AC6: refused proposals change no request, offer or audit row');
select is((select count(*) from public.slot_offers where request_id = 'd1310000-0000-4000-8000-000000000001'),
  2::bigint, 'AC6: the refused second proposal leaves the first offers as they were');

-- Offers for Q3, Q4 (Ville at slots used by AC8) and Q5 (AC9).
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);
insert into res select 'q3', public.propose_slots('d1310000-0000-4000-8000-000000000003',
  pg_temp.slots(day0, array[['3 days 14 hours', 'e0000000-0000-4000-8000-000000000012', 'false']])) from fx;
insert into res select 'q4', public.propose_slots('d1310000-0000-4000-8000-000000000004',
  pg_temp.slots(day0, array[['4 days 14 hours', 'e0000000-0000-4000-8000-000000000012', 'false']])) from fx;
insert into res select 'q5', public.propose_slots('d1310000-0000-4000-8000-000000000005',
  pg_temp.slots(day0, array[['5 days 14 hours', 'e0000000-0000-4000-8000-000000000012', 'false']])) from fx;
reset role;
select ok((select bool_and((r->>'ok')::boolean) from res where name in ('q3', 'q4', 'q5')),
  'AC6: one-slot proposals succeed');

-- =============================================================================================
-- AC10: what customers can read about the offers and their regular cleaner
-- =============================================================================================
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000004","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000003"}}',
  true);
select is((select count(*) from public.slot_offers), 0::bigint, 'AC10: a customer reads no slot_offers rows');
select set_eq(
  $$select request_id, lower(during), regular_first_name from public.my_slot_offers()
    where request_id = 'd1310000-0000-4000-8000-000000000001'$$,
  $$select 'd1310000-0000-4000-8000-000000000001'::uuid as id, day0 + interval '1 day 10 hours' as s, 'Maija' as n from fx
    union all
    select 'd1310000-0000-4000-8000-000000000001'::uuid, day0 + interval '1 day 14 hours', null from fx$$,
  'AC10: my_slot_offers() gives the regular slot the first name only, the other slot no name');
select is((select count(*) from public.my_slot_offers() where request_id::text not like 'd1310000-%'),
  0::bigint, 'AC10: my_slot_offers() has nothing beyond the caller''s own fixtures');
select results_eq(
  $$select site_id, first_name from public.my_regular_cleaners()$$,
  $$values ('b0000000-0000-4000-8000-000000000008'::uuid, 'Maija')$$,
  'AC10: my_regular_cleaners() gives the household''s home and "Maija"');

select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000001"}}',
  true);
select is((select count(*) from public.my_slot_offers()), 0::bigint,
  'AC10: another customer sees none of the household''s offers');
select is((select count(*) from public.my_regular_cleaners()), 0::bigint,
  'AC10: a business customer has no regular cleaner');

-- =============================================================================================
-- AC7: choose_slot, refusals first, then the happy path
-- =============================================================================================
-- Another customer.
insert into res select 'choose_other', public.choose_slot('d1310000-0000-4000-8000-000000000001',
  day0 + interval '1 day 14 hours') from fx;
-- The supervisor.
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);
select throws_ok(
  $$select public.choose_slot('d1310000-0000-4000-8000-000000000001',
    (select day0 + interval '1 day 14 hours' from fx))$$,
  '42501', null, 'AC7: the supervisor cannot choose for the customer');
-- The owner with a start that was not offered, and on a request that is not awaiting them.
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000004","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000003"}}',
  true);
insert into res select 'choose_unoffered', public.choose_slot('d1310000-0000-4000-8000-000000000001',
  day0 + interval '1 day 12 hours') from fx;
insert into res select 'choose_not_awaiting', public.choose_slot('d1310000-0000-4000-8000-000000000002',
  day0 + interval '2 days 14 hours') from fx;
reset role;

select is((select r->>'error' from res where name = 'choose_other'), 'request_not_found',
  'AC7: another customer''s choice is refused');
select is((select r->>'error' from res where name = 'choose_unoffered'), 'slot_not_offered',
  'AC7: a start that was not offered is refused');
select is((select r->>'error' from res where name = 'choose_not_awaiting'), 'request_not_open',
  'AC7: a request that is not awaiting the customer is refused');
select ok(
  (select status from public.change_requests where id = 'd1310000-0000-4000-8000-000000000001') = 'awaiting_customer'
  and (select count(*) from public.slot_offers where request_id = 'd1310000-0000-4000-8000-000000000001') = 2
  and (select lower(during) from public.bookings where id = 'd1300000-0000-4000-8000-000000000001')
      = (select day0 + interval '10 hours' from fx)
  and (select worker_id from public.shifts
       where booking_id = 'd1300000-0000-4000-8000-000000000001' and status = 'active')
      = 'e0000000-0000-4000-8000-000000000011'
  and not exists (select 1 from public.audit_log where action = 'slot_chosen'),
  'AC7: refused choices change no request, offer, booking, shift or audit row');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000004","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000003"}}',
  true);
insert into res select 'choose', public.choose_slot('d1310000-0000-4000-8000-000000000001',
  day0 + interval '1 day 14 hours') from fx;
insert into res select 'choose_again', public.choose_slot('d1310000-0000-4000-8000-000000000001',
  day0 + interval '1 day 14 hours') from fx;
reset role;

select is((select r from res where name = 'choose'), '{"ok": true}'::jsonb, 'AC7: the customer picks an offered time');
select is((select during from public.bookings where id = 'd1300000-0000-4000-8000-000000000001'),
  (select tstzrange(day0 + interval '1 day 14 hours', day0 + interval '1 day 17 hours') from fx),
  'AC7: the booking moved to the slot');
select is((select status from public.shifts
           where booking_id = 'd1300000-0000-4000-8000-000000000001'
             and worker_id = 'e0000000-0000-4000-8000-000000000011'),
  'cancelled', 'AC7: the old shift is cancelled');
select results_eq(
  $$select worker_id, during from public.shifts
    where booking_id = 'd1300000-0000-4000-8000-000000000001' and status = 'active'$$,
  $$select 'e0000000-0000-4000-8000-000000000012'::uuid,
           tstzrange(day0 + interval '1 day 14 hours', day0 + interval '1 day 17 hours') from fx$$,
  'AC7: one active shift for the offer''s cleaner at the slot');
select is((select status from public.change_requests where id = 'd1310000-0000-4000-8000-000000000001'),
  'approved', 'AC7: the request is approved');
select is((select count(*) from public.audit_log
           where action = 'slot_chosen' and request_id = 'd1310000-0000-4000-8000-000000000001'),
  1::bigint, 'AC7: one slot_chosen audit row');
select is((select r->>'error' from res where name = 'choose_again'), 'request_not_open',
  'AC7: choosing again on the approved request is refused');

-- =============================================================================================
-- AC8: choose_slot when the slot's cleaner became unavailable
-- =============================================================================================
-- Q3: Ville is now absent at the offered time. Q4: Ville now has an overlapping active shift.
insert into public.absences (worker_id, during, reason)
select 'e0000000-0000-4000-8000-000000000012',
       tstzrange(day0 + interval '3 days 13 hours', day0 + interval '3 days 18 hours'), 'sairas'
from fx;
insert into public.bookings (id, site_id, during, tasks)
select 'd1300000-0000-4000-8000-000000000021', 'b0000000-0000-4000-8000-000000000002',
       tstzrange(day0 + interval '4 days 15 hours', day0 + interval '4 days 16 hours'), array['perussiivous']
from fx;
insert into public.shifts (worker_id, booking_id, during)
select 'e0000000-0000-4000-8000-000000000012', id, during
from public.bookings where id = 'd1300000-0000-4000-8000-000000000021';

create temp table before_conflict as
select b.id, b.during, b.status as booking_status, s.id as shift_id, s.worker_id, s.status as shift_status
from public.bookings b join public.shifts s on s.booking_id = b.id
where b.id in ('d1300000-0000-4000-8000-000000000003', 'd1300000-0000-4000-8000-000000000004');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000004","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000003"}}',
  true);
insert into res select 'absent', public.choose_slot('d1310000-0000-4000-8000-000000000003',
  day0 + interval '3 days 14 hours') from fx;
insert into res select 'overlap', public.choose_slot('d1310000-0000-4000-8000-000000000004',
  day0 + interval '4 days 14 hours') from fx;
reset role;

select is((select r->>'error' from res where name = 'absent'), 'slot_taken',
  'AC8: an absence at the chosen slot gives slot_taken');
select is((select r->>'error' from res where name = 'overlap'), 'slot_taken',
  'AC8: an overlapping shift at the chosen slot gives slot_taken');
select is(
  (select array_agg(status order by id) from public.change_requests
   where id in ('d1310000-0000-4000-8000-000000000003', 'd1310000-0000-4000-8000-000000000004')),
  array['new', 'new'], 'AC8: both requests are back to new');
select is((select count(*) from public.slot_offers
           where request_id in ('d1310000-0000-4000-8000-000000000003', 'd1310000-0000-4000-8000-000000000004')),
  0::bigint, 'AC8: their offers are deleted');
select is((select count(*) from public.audit_log
           where action = 'assign_conflict'
             and request_id in ('d1310000-0000-4000-8000-000000000003', 'd1310000-0000-4000-8000-000000000004')),
  2::bigint, 'AC8: one assign_conflict audit row each');
select set_eq(
  $$select b.id, b.during, b.status as booking_status, s.id as shift_id, s.worker_id, s.status as shift_status
    from public.bookings b join public.shifts s on s.booking_id = b.id
    where b.id in ('d1300000-0000-4000-8000-000000000003', 'd1300000-0000-4000-8000-000000000004')$$,
  $$select * from before_conflict$$,
  'AC8: the bookings and their shifts are unchanged');
select is((select count(*) from public.audit_log
           where action = 'slot_chosen'
             and request_id in ('d1310000-0000-4000-8000-000000000003', 'd1310000-0000-4000-8000-000000000004')),
  0::bigint, 'AC8: no slot_chosen audit row');

-- =============================================================================================
-- AC9: decline_slots
-- =============================================================================================
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000001"}}',
  true);
insert into res values ('decline_other', public.decline_slots('d1310000-0000-4000-8000-000000000005'));
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);
select throws_ok($$select public.decline_slots('d1310000-0000-4000-8000-000000000005')$$,
  '42501', null, 'AC9: the supervisor cannot decline for the customer');
reset role;
select is((select r->>'error' from res where name = 'decline_other'), 'request_not_found',
  'AC9: another customer cannot decline');
select ok(
  (select status from public.change_requests where id = 'd1310000-0000-4000-8000-000000000005') = 'awaiting_customer'
  and (select count(*) from public.slot_offers where request_id = 'd1310000-0000-4000-8000-000000000005') = 1,
  'AC9: a refused decline changes nothing');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000004","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000003"}}',
  true);
insert into res values ('decline', public.decline_slots('d1310000-0000-4000-8000-000000000005'));
reset role;
select is((select r from res where name = 'decline'), '{"ok": true}'::jsonb, 'AC9: the owner declines the offers');
select is((select status from public.change_requests where id = 'd1310000-0000-4000-8000-000000000005'),
  'new', 'AC9: the request is back to new');
select is((select count(*) from public.slot_offers where request_id = 'd1310000-0000-4000-8000-000000000005'),
  0::bigint, 'AC9: the offers are deleted');
select is((select count(*) from public.audit_log
           where action = 'slots_declined' and request_id = 'd1310000-0000-4000-8000-000000000005'),
  1::bigint, 'AC9: one slots_declined audit row');

-- =============================================================================================
-- AC11: skip requests
-- =============================================================================================
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000004","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000003"}}',
  true);
select lives_ok(
  $$insert into public.change_requests (booking_id, kind, customer_note)
    values ('d1300000-0000-4000-8000-000000000011', 'skip', 'Olemme matkoilla')$$,
  'AC11: the household asks to skip a regular visit');
select throws_ok(
  $$insert into public.change_requests (booking_id, kind)
    values ('d1300000-0000-4000-8000-000000000006', 'skip')$$,
  '23514', null, 'AC11: a one-off home booking cannot be skipped');
select throws_ok(
  $$insert into public.change_requests (booking_id, kind, requested_start)
    values ('d1300000-0000-4000-8000-000000000012', 'skip', now() + interval '70 days')$$,
  '23514', null, 'AC11: a skip with a requested start fails the check constraint');
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000001"}}',
  true);
select throws_ok(
  $$insert into public.change_requests (booking_id, kind)
    values ('d1300000-0000-4000-8000-000000000007', 'skip')$$,
  '23514', null, 'AC11: a business booking cannot be skipped');
reset role;
select is((select count(*) from public.change_requests
           where booking_id in ('d1300000-0000-4000-8000-000000000006', 'd1300000-0000-4000-8000-000000000007',
                                'd1300000-0000-4000-8000-000000000012')),
  0::bigint, 'AC11: the refused skips left no request');
-- The accepted skip's id, for AC12 (customers cannot set the id themselves).
create temp table skip_req as
select id from public.change_requests where booking_id = 'd1300000-0000-4000-8000-000000000011';
grant select on skip_req to authenticated;

-- =============================================================================================
-- AC12: approve_skip
-- =============================================================================================
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000004","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000003"}}',
  true);
select throws_ok($$select public.approve_skip((select id from skip_req))$$,
  '42501', null, 'AC12: a customer cannot approve a skip');
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);
insert into res values
  ('skip_move', public.approve_skip('d1310000-0000-4000-8000-000000000002')),
  ('skip_started', public.approve_skip('d1310000-0000-4000-8000-000000000008'));
reset role;
select is((select r->>'error' from res where name = 'skip_move'), 'wrong_kind',
  'AC12: a move request cannot be approved as a skip');
select is((select r->>'error' from res where name = 'skip_started'), 'booking_not_open',
  'AC12: a started booking cannot be skipped');
select ok(
  (select status from public.change_requests where id = 'd1310000-0000-4000-8000-000000000002') = 'new'
  and (select status from public.change_requests where id = 'd1310000-0000-4000-8000-000000000008') = 'new'
  and (select status from public.change_requests where id = (select id from skip_req)) = 'new'
  and (select status from public.bookings where id = 'd1300000-0000-4000-8000-000000000002') = 'scheduled'
  and (select status from public.bookings where id = 'd1300000-0000-4000-8000-000000000011') = 'scheduled'
  and (select status from public.bookings where id = 'd1300000-0000-4000-8000-000000000018') = 'scheduled'
  and (select count(*) from public.shifts
       where booking_id = 'd1300000-0000-4000-8000-000000000002' and status = 'active') = 1
  and not exists (select 1 from public.audit_log where action = 'skip_approved'),
  'AC12: refused approvals change nothing');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);
insert into res values ('skip', public.approve_skip((select id from skip_req)));
reset role;
select is((select r from res where name = 'skip'), '{"ok": true}'::jsonb, 'AC12: the supervisor approves the skip');
select is((select status from public.bookings where id = 'd1300000-0000-4000-8000-000000000011'),
  'cancelled', 'AC12: the booking is cancelled');
select is(
  (select array_agg(status) from public.shifts where booking_id = 'd1300000-0000-4000-8000-000000000011'),
  array['cancelled'], 'AC12: its shift is cancelled and no active shift remains');
select is((select status from public.change_requests where id = (select id from skip_req)),
  'approved', 'AC12: the request is approved');
select is((select count(*) from public.audit_log
           where action = 'skip_approved' and request_id = (select id from skip_req)),
  1::bigint, 'AC12: one skip_approved audit row');

-- =============================================================================================
-- AC13: reassign_regular_visit
-- =============================================================================================
-- Reassign from R4's date (day0 + 14 days): R3 is before it, R7 is not listed, R6 overlaps
-- Ville's own shift, and the started booking is listed but must stay untouched.
create temp table shifts_before as
select id, worker_id, booking_id, during, status from public.shifts;
create temp table audit_before as select count(*) as n from public.audit_log;
grant select on shifts_before, audit_before to authenticated;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000004","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000003"}}',
  true);
select throws_ok(
  $$select public.reassign_regular_visit((select visit_id from fx), 'e0000000-0000-4000-8000-000000000012',
    (select (day0 at time zone 'Europe/Helsinki')::date + 14 from fx), '{}')$$,
  '42501', null, 'AC13: a customer cannot change the regular cleaner');

select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);
insert into res select 'reassign_empty', public.reassign_regular_visit(visit_id,
  'e0000000-0000-4000-8000-000000000012', (day0 at time zone 'Europe/Helsinki')::date + 14, '{}')
from fx;
insert into res select 'reassign_all_overlap', public.reassign_regular_visit(visit_id,
  'e0000000-0000-4000-8000-000000000012', (day0 at time zone 'Europe/Helsinki')::date + 14,
  array['d1300000-0000-4000-8000-000000000016'::uuid])
from fx;
reset role;

select is((select r->>'error' from res where name = 'reassign_empty'), 'nothing_movable',
  'AC13: an empty list is refused with nothing_movable');
select is((select r->>'error' from res where name = 'reassign_all_overlap'), 'nothing_movable',
  'AC13: a list where every booking overlaps is refused with nothing_movable');
select is((select worker_id from public.regular_visits where id = (select visit_id from fx)),
  'e0000000-0000-4000-8000-000000000011'::uuid, 'AC13: after a refusal Maija is still the regular cleaner');
select set_eq($$select id, worker_id, booking_id, during, status from public.shifts$$,
  $$select * from shifts_before$$, 'AC13: after a refusal every shift is unchanged');
select is((select count(*) from public.audit_log), (select n from audit_before),
  'AC13: after a refusal the audit log is unchanged');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);
insert into res select 'reassign', public.reassign_regular_visit(visit_id,
  'e0000000-0000-4000-8000-000000000012', (day0 at time zone 'Europe/Helsinki')::date + 14,
  array['d1300000-0000-4000-8000-000000000013', 'd1300000-0000-4000-8000-000000000014',
        'd1300000-0000-4000-8000-000000000015', 'd1300000-0000-4000-8000-000000000016',
        'd1300000-0000-4000-8000-000000000018']::uuid[])
from fx;
reset role;

select is((select r from res where name = 'reassign'),
  '{"ok": true, "moved": ["d1300000-0000-4000-8000-000000000014", "d1300000-0000-4000-8000-000000000015"], "kept": ["d1300000-0000-4000-8000-000000000016"]}'::jsonb,
  'AC13: R4 and R5 moved, R6 kept');
select is((select worker_id from public.regular_visits where id = (select visit_id from fx)),
  'e0000000-0000-4000-8000-000000000012'::uuid, 'AC13: Ville is now the regular cleaner');
select set_eq(
  $$select booking_id, worker_id from public.shifts
    where status = 'active' and booking_id in ('d1300000-0000-4000-8000-000000000014',
                                               'd1300000-0000-4000-8000-000000000015')$$,
  $$values ('d1300000-0000-4000-8000-000000000014'::uuid, 'e0000000-0000-4000-8000-000000000012'::uuid),
           ('d1300000-0000-4000-8000-000000000015'::uuid, 'e0000000-0000-4000-8000-000000000012'::uuid)$$,
  'AC13: the moved bookings have one active shift each, for Ville');
select is((select count(*) from public.shifts
           where status = 'cancelled' and worker_id = 'e0000000-0000-4000-8000-000000000011'
             and booking_id in ('d1300000-0000-4000-8000-000000000014', 'd1300000-0000-4000-8000-000000000015')),
  2::bigint, 'AC13: Maija''s shifts on the moved bookings are cancelled');
select set_eq(
  $$select id, worker_id, booking_id, during, status from public.shifts
    where booking_id in ('d1300000-0000-4000-8000-000000000013', 'd1300000-0000-4000-8000-000000000016',
                         'd1300000-0000-4000-8000-000000000017', 'd1300000-0000-4000-8000-000000000018')$$,
  $$select * from shifts_before
    where booking_id in ('d1300000-0000-4000-8000-000000000013', 'd1300000-0000-4000-8000-000000000016',
                         'd1300000-0000-4000-8000-000000000017', 'd1300000-0000-4000-8000-000000000018')$$,
  'AC13: the kept, earlier, unlisted and started bookings keep their shifts exactly');
select results_eq(
  $$select details->'moved', details->'kept', details->>'previous_worker_id', details->>'worker_id', request_id
    from public.audit_log where action = 'regular_visit_reassigned'$$,
  $$values ('["d1300000-0000-4000-8000-000000000014", "d1300000-0000-4000-8000-000000000015"]'::jsonb,
            '["d1300000-0000-4000-8000-000000000016"]'::jsonb,
            'e0000000-0000-4000-8000-000000000011', 'e0000000-0000-4000-8000-000000000012', null::uuid)$$,
  'AC13: one regular_visit_reassigned audit row with the cleaners and bookings, no request');

-- AC10 after the change: the household now sees the new cleaner's first name.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000004","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000003"}}',
  true);
select results_eq($$select first_name from public.my_regular_cleaners()$$, $$values ('Ville')$$,
  'AC10: after the reassign my_regular_cleaners() gives the new first name');
reset role;

select * from finish();
rollback;
