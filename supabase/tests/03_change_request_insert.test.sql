-- AC6, AC7: customers insert change requests directly; nothing else is writable.
begin;
create extension if not exists pgtap with schema extensions;
select plan(64);

-- Fresh bookings with no open request. Site 2 belongs to customer 1, site 3 to customer 2.
-- now() is fixed for the whole transaction, so the 24 h boundary is exact.
insert into public.bookings (id, site_id, during, tasks, status) values
  ('f2000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002',
   tstzrange(now() + interval '48 hours', now() + interval '50 hours'), array['perussiivous'], 'scheduled'),
  ('f2000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002',
   tstzrange(now() + interval '23 hours 59 minutes', now() + interval '26 hours'), array['perussiivous'], 'scheduled'),
  ('f2000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000002',
   tstzrange(now() + interval '24 hours', now() + interval '26 hours'), array['perussiivous'], 'scheduled'),
  ('f2000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000002',
   tstzrange(now() + interval '48 hours', now() + interval '50 hours'), array['perussiivous'], 'scheduled'),
  ('f2000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000003',
   tstzrange(now() + interval '48 hours', now() + interval '50 hours'), array['perussiivous'], 'scheduled'),
  ('f2000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000002',
   tstzrange(now() - interval '1 hour', now() + interval '1 hour'), array['perussiivous'], 'scheduled'),
  ('f2000000-0000-4000-8000-000000000007', 'b0000000-0000-4000-8000-000000000002',
   tstzrange(now() + interval '48 hours', now() + interval '50 hours'), array['perussiivous'], 'cancelled'),
  ('f2000000-0000-4000-8000-000000000008', 'b0000000-0000-4000-8000-000000000002',
   tstzrange(now() + interval '48 hours', now() + interval '50 hours'), array['perussiivous'], 'scheduled');

-- Act as customer 1.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000001"}}',
  true);

-- AC6: allowed inserts.
select lives_ok(
  $$insert into public.change_requests (booking_id, kind, requested_start, customer_note)
    values ('f2000000-0000-4000-8000-000000000001', 'move', now() + interval '72 hours', 'Siirto torstaille')$$,
  'AC6: customer inserts a move request for its own future booking'
);
select lives_ok(
  $$insert into public.change_requests (booking_id, kind, requested_duration_minutes)
    values ('f2000000-0000-4000-8000-000000000002', 'scope', 180)$$,
  'AC6: customer inserts a scope request with only a duration'
);
select lives_ok(
  $$insert into public.change_requests (booking_id, kind, requested_start)
    values ('f2000000-0000-4000-8000-000000000003', 'move', now() + interval '48 hours')$$,
  'AC6: customer inserts a move request for a booking exactly 24 h ahead'
);
select lives_ok(
  $$insert into public.change_requests (booking_id, kind, requested_start)
    values ('f2000000-0000-4000-8000-000000000004', 'move', now() + interval '10 hours')$$,
  'AC6: customer inserts a move request to a time earlier than the booking'
);

-- AC7: rejected inserts.
select throws_ok(
  $$insert into public.change_requests (booking_id, kind, requested_start)
    values ('f2000000-0000-4000-8000-000000000005', 'move', now() + interval '72 hours')$$,
  '42501', null, 'AC7: insert for another customer''s booking is rejected'
);
select throws_ok(
  $$insert into public.change_requests (booking_id, kind, requested_start)
    values ('f2000000-0000-4000-8000-000000000006', 'move', now() + interval '72 hours')$$,
  '42501', null, 'AC7: insert for a booking that has started is rejected'
);
select throws_ok(
  $$insert into public.change_requests (booking_id, kind, requested_start)
    values ('f2000000-0000-4000-8000-000000000007', 'move', now() + interval '72 hours')$$,
  '42501', null, 'AC7: insert for a cancelled booking is rejected'
);
select throws_ok(
  $$insert into public.change_requests (booking_id, kind, requested_duration_minutes)
    values ('f2000000-0000-4000-8000-000000000001', 'scope', 240)$$,
  '23505', null, 'AC7: a second open request on the same booking is rejected'
);
select throws_ok(
  $$insert into public.change_requests (booking_id, kind, requested_start, status)
    values ('f2000000-0000-4000-8000-000000000008', 'move', now() + interval '72 hours', 'approved')$$,
  '42501', null, 'AC7: a customer cannot set the status'
);
select throws_ok(
  $$insert into public.change_requests (booking_id, kind, requested_start, customer_id)
    values ('f2000000-0000-4000-8000-000000000008', 'move', now() + interval '72 hours',
            'c0000000-0000-4000-8000-000000000002')$$,
  '42501', null, 'AC7: a customer cannot set customer_id'
);
select throws_ok(
  $$insert into public.change_requests (booking_id, kind)
    values ('f2000000-0000-4000-8000-000000000008', 'move')$$,
  '23514', null, 'AC7: a move without requested_start is rejected'
);
select throws_ok(
  $$insert into public.change_requests (booking_id, kind, requested_tasks)
    values ('f2000000-0000-4000-8000-000000000008', 'scope', array['perussiivous', 'autonpesu'])$$,
  '23514', null, 'AC7: an unknown task value is rejected'
);
select throws_ok(
  $$insert into public.change_requests (booking_id, kind)
    values ('f2000000-0000-4000-8000-000000000008', 'scope')$$,
  '23514', null, 'AC7 edge: a scope request with neither duration nor tasks is rejected'
);
select throws_ok(
  $$insert into public.change_requests (booking_id, kind, requested_start)
    values ('f2000000-0000-4000-8000-000000000008', 'move', now() - interval '3 days')$$,
  '42501', null, 'AC7: a move with a requested start in the past is rejected'
);
select throws_ok(
  $$insert into public.change_requests (booking_id, kind, requested_start)
    values ('f2000000-0000-4000-8000-0000000000ff', 'move', now() + interval '72 hours')$$,
  '42501', null, 'AC7: an unknown booking id is rejected like another customer''s booking'
);

-- AC7: no direct update or delete for the customer.
select throws_ok(format('update public.%I set %I = %I', t, c, c), '42501', null,
                 format('AC7: customer cannot update %s', t))
from (values ('customers', 'name'), ('sites', 'name'), ('workers', 'name'),
             ('worker_availability', 'iso_weekday'), ('reserve_slots', 'during'), ('absences', 'reason'),
             ('bookings', 'status'), ('shifts', 'status'), ('change_requests', 'status'),
             ('audit_log', 'action')) as x(t, c);
select throws_ok(format('delete from public.%I', t), '42501', null,
                 format('AC7: customer cannot delete from %s', t))
from unnest(array['customers', 'sites', 'workers', 'worker_availability', 'reserve_slots', 'absences',
                  'bookings', 'shifts', 'change_requests', 'audit_log']) as t;

-- AC7: no direct update, delete or other insert for the supervisor either.
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);

select throws_ok(format('update public.%I set %I = %I', t, c, c), '42501', null,
                 format('AC7: supervisor cannot update %s', t))
from (values ('customers', 'name'), ('sites', 'name'), ('workers', 'name'),
             ('worker_availability', 'iso_weekday'), ('reserve_slots', 'during'), ('absences', 'reason'),
             ('bookings', 'status'), ('shifts', 'status'), ('change_requests', 'status'),
             ('audit_log', 'action')) as x(t, c);
select throws_ok(format('delete from public.%I', t), '42501', null,
                 format('AC7: supervisor cannot delete from %s', t))
from unnest(array['customers', 'sites', 'workers', 'worker_availability', 'reserve_slots', 'absences',
                  'bookings', 'shifts', 'change_requests', 'audit_log']) as t;

select throws_ok(
  $$insert into public.shifts (worker_id, booking_id, during)
    values ('e0000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-000000000008',
            tstzrange(now() + interval '48 hours', now() + interval '50 hours'))$$,
  '42501', null, 'AC7 edge: supervisor cannot insert a shift directly'
);
select throws_ok(
  $$insert into public.bookings (site_id, during, tasks)
    values ('b0000000-0000-4000-8000-000000000002',
            tstzrange(now() + interval '48 hours', now() + interval '50 hours'), array['perussiivous'])$$,
  '42501', null, 'AC7 edge: supervisor cannot insert a booking directly'
);

reset role;

-- AC6: what the triggers filled in (checked as postgres).
select results_eq(
  $$select customer_id, status, urgency_at_creation from public.change_requests
    where booking_id = 'f2000000-0000-4000-8000-000000000001'$$,
  $$values ('c0000000-0000-4000-8000-000000000001'::uuid, 'new'::text, 'advance'::text)$$,
  'AC6: customer_id comes from the booking, status is new, 48 h ahead is advance'
);
select is(
  (select count(*) from public.audit_log a join public.change_requests r on r.id = a.request_id
   where r.booking_id = 'f2000000-0000-4000-8000-000000000001' and a.action = 'request_created'),
  1::bigint,
  'AC6: one request_created audit row is written'
);
select is(
  (select count(*) from public.audit_log a join public.change_requests r on r.id = a.request_id
   where r.booking_id = 'f2000000-0000-4000-8000-000000000001'),
  1::bigint,
  'AC6: no other audit rows are written for the new request'
);
select is(
  (select urgency_at_creation from public.change_requests where booking_id = 'f2000000-0000-4000-8000-000000000002'),
  'short_notice',
  'AC6: a booking 23 h 59 min ahead is short_notice'
);
select is(
  (select urgency_at_creation from public.change_requests where booking_id = 'f2000000-0000-4000-8000-000000000003'),
  'advance',
  'AC6: a booking exactly 24 h ahead is advance (boundary)'
);
select is(
  (select urgency_at_creation from public.change_requests where booking_id = 'f2000000-0000-4000-8000-000000000004'),
  'short_notice',
  'AC6: a requested start 10 h ahead makes a 48 h booking short_notice'
);
select is(
  (select count(*) from public.change_requests where booking_id = 'f2000000-0000-4000-8000-000000000008'),
  0::bigint,
  'AC7: none of the rejected inserts left a row'
);

select * from finish();
rollback;
