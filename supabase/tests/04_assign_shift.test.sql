-- AC8, AC9: assign_shift moves the work in one transaction, or changes nothing.
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

-- Seeded scenario 2 (scope request at site 2), captured before adding fixtures at site 2.
create temp table s2 as
select r.id as request_id, b.id as booking_id, lower(b.during) as start_at, sh.worker_id
from public.change_requests r
join public.bookings b on b.id = r.booking_id
join public.shifts sh on sh.booking_id = b.id and sh.status = 'active'
where r.kind = 'scope' and b.site_id = 'b0000000-0000-4000-8000-000000000002' and r.status = 'new';

-- Fixtures 60 days ahead (Helsinki midnight), where the seed has no shifts.
create temp table fx as
select ((now() at time zone 'Europe/Helsinki')::date + 60)::timestamp at time zone 'Europe/Helsinki' as day0;

create temp table res (name text primary key, r jsonb);
grant select, insert on res to authenticated;
grant select on fx, s2 to authenticated;

-- Bookings (site 2, customer 1).
insert into public.bookings (id, site_id, during, tasks)
select v.id::uuid, 'b0000000-0000-4000-8000-000000000002',
       tstzrange(day0 + v.s, day0 + v.e), array['perussiivous']
from fx, (values
  ('f3000000-0000-4000-8000-000000000001', interval '10 hours', interval '12 hours'),
  ('f3000000-0000-4000-8000-000000000002', interval '14 hours', interval '16 hours'),
  ('f3000000-0000-4000-8000-000000000003', interval '2 days 10 hours', interval '2 days 12 hours'),
  ('f3000000-0000-4000-8000-000000000004', interval '3 days 10 hours', interval '3 days 12 hours'),
  ('f3000000-0000-4000-8000-000000000005', interval '3 days 16 hours', interval '3 days 18 hours'),
  ('f3000000-0000-4000-8000-000000000006', interval '4 days 10 hours', interval '4 days 12 hours')
) as v(id, s, e);

-- Bookings that are no longer open: one cancelled (site 2), one that started an hour ago (site 2, no shift).
insert into public.bookings (id, site_id, during, tasks, status)
select 'f3000000-0000-4000-8000-000000000007', 'b0000000-0000-4000-8000-000000000002',
       tstzrange(day0 + interval '6 days 10 hours', day0 + interval '6 days 12 hours'), array['perussiivous'], 'cancelled'
from fx;
insert into public.bookings (id, site_id, during, tasks, status) values
  ('f3000000-0000-4000-8000-000000000008', 'b0000000-0000-4000-8000-000000000002',
   tstzrange(now() - interval '1 hour', now() + interval '1 hour'), array['perussiivous'], 'scheduled');

-- Current shifts: worker 1 holds bookings 1, 2, 4 and 6; worker 4 holds 3; worker 6 holds 5 (the blocker).
insert into public.shifts (id, worker_id, booking_id, during)
select v.sid::uuid, v.wid::uuid, b.id, b.during
from (values
  ('f4000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000001'),
  ('f4000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000002'),
  ('f4000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000004', 'f3000000-0000-4000-8000-000000000003'),
  ('f4000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000004'),
  ('f4000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-000000000006', 'f3000000-0000-4000-8000-000000000005'),
  ('f4000000-0000-4000-8000-000000000006', 'e0000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000006')
) as v(sid, wid, bid)
join public.bookings b on b.id = v.bid::uuid;

-- Requests (inserted as postgres; the triggers fill customer_id and urgency).
insert into public.change_requests (id, booking_id, kind, requested_start, requested_duration_minutes, requested_tasks)
select v.id::uuid, v.bid::uuid, v.kind, day0 + v.st, v.dur, v.tasks
from fx, (values
  -- R1: move booking 1 to day 1, 13:00.
  ('f5000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000001', 'move', interval '1 day 13 hours', null::int, null::text[]),
  -- R2: scope booking 2 to 3 h with windows.
  ('f5000000-0000-4000-8000-000000000002', 'f3000000-0000-4000-8000-000000000002', 'scope', null, 180, array['perussiivous', 'ikkunanpesu']),
  -- R3: scope booking 3 to 150 min.
  ('f5000000-0000-4000-8000-000000000003', 'f3000000-0000-4000-8000-000000000003', 'scope', null, 150, null),
  -- R4: move booking 4 to 15:00 to 17:00, which overlaps worker 6's shift 16:00 to 18:00.
  ('f5000000-0000-4000-8000-000000000004', 'f3000000-0000-4000-8000-000000000004', 'move', interval '3 days 15 hours', null, null),
  -- R5: already rejected.
  ('f5000000-0000-4000-8000-000000000005', 'f3000000-0000-4000-8000-000000000006', 'move', interval '5 days 10 hours', null, null),
  -- R6: move the cancelled booking to a free slot.
  ('f5000000-0000-4000-8000-000000000006', 'f3000000-0000-4000-8000-000000000007', 'move', interval '6 days 14 hours', null, null),
  -- R7: move the started booking to a free slot.
  ('f5000000-0000-4000-8000-000000000007', 'f3000000-0000-4000-8000-000000000008', 'move', interval '5 days 14 hours', null, null)
) as v(id, bid, kind, st, dur, tasks);

-- Plan 006 AC10 (BUG-002): a future booking (site 2, no shift) whose move requests point to a time
-- that has already passed (R8 on booking 9, an hour ago) or is exactly now (R9 on booking 10;
-- now() is fixed in a transaction). Neither booking has a shift.
insert into public.bookings (id, site_id, during, tasks)
select v.id::uuid, 'b0000000-0000-4000-8000-000000000002', tstzrange(day0 + v.s, day0 + v.e), array['perussiivous']
from fx, (values
  ('f3000000-0000-4000-8000-000000000009', interval '7 days 10 hours', interval '7 days 12 hours'),
  ('f3000000-0000-4000-8000-000000000010', interval '8 days 10 hours', interval '8 days 12 hours')
) as v(id, s, e);
insert into public.change_requests (id, booking_id, kind, requested_start) values
  ('f5000000-0000-4000-8000-000000000008', 'f3000000-0000-4000-8000-000000000009', 'move', now() - interval '1 hour'),
  ('f5000000-0000-4000-8000-000000000009', 'f3000000-0000-4000-8000-000000000010', 'move', now());

update public.change_requests set status = 'awaiting_customer' where id = 'f5000000-0000-4000-8000-000000000003';
update public.change_requests set status = 'rejected', decided_at = now() where id = 'f5000000-0000-4000-8000-000000000005';

-- Act as the supervisor.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);

insert into res values
  ('r1', public.assign_shift('f5000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002')),
  ('r2', public.assign_shift('f5000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000003', 'Kiireellinen asiakas, ylitys hyvaksytty'));
insert into res values
  ('r3', public.assign_shift('f5000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000005', '   '));
insert into res
  select 's2', public.assign_shift(request_id, worker_id) from s2;
insert into res values
  ('r4', public.assign_shift('f5000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000006'));
insert into res values
  ('r1_again', public.assign_shift('f5000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002'));
insert into res values
  ('missing_request', public.assign_shift('f5000000-0000-4000-8000-0000000000ff', 'e0000000-0000-4000-8000-000000000002'));
insert into res values
  ('rejected', public.assign_shift('f5000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-000000000002'));
insert into res values
  ('cancelled_booking', public.assign_shift('f5000000-0000-4000-8000-000000000006', 'e0000000-0000-4000-8000-000000000002'));
insert into res values
  ('started_booking', public.assign_shift('f5000000-0000-4000-8000-000000000007', 'e0000000-0000-4000-8000-000000000002'));
insert into res values
  ('missing_worker', public.assign_shift('f5000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-0000000000ff'));
insert into res values
  ('time_passed', public.assign_shift('f5000000-0000-4000-8000-000000000008', 'e0000000-0000-4000-8000-000000000002', 'Ohitus')),
  ('time_now', public.assign_shift('f5000000-0000-4000-8000-000000000009', 'e0000000-0000-4000-8000-000000000002'));

-- AC9: callers without the supervisor role are refused.
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000001"}}',
  true);
select throws_ok(
  $$select public.assign_shift('f5000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000002')$$,
  '42501', null, 'AC9: a customer calling assign_shift gets 42501'
);
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000009","role":"authenticated"}', true);
select throws_ok(
  $$select public.assign_shift('f5000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000002')$$,
  '42501', null, 'AC9 edge: a user with no role calling assign_shift gets 42501'
);

reset role;

-- AC8: R1, move to another worker.
select ok(
  (select (r->>'ok')::boolean and r->>'shift_id' is not null from res where name = 'r1'),
  'AC8: move to another worker returns ok true with a shift_id'
);
select is(
  (select status from public.shifts where id = 'f4000000-0000-4000-8000-000000000001'),
  'cancelled', 'AC8: the old shift is cancelled'
);
select results_eq(
  $$select id, worker_id, during from public.shifts
    where booking_id = 'f3000000-0000-4000-8000-000000000001' and status = 'active'$$,
  $$select (select (r->>'shift_id')::uuid from res where name = 'r1'),
           'e0000000-0000-4000-8000-000000000002'::uuid,
           tstzrange(day0 + interval '1 day 13 hours', day0 + interval '1 day 15 hours') from fx$$,
  'AC8: exactly one active shift, for the new worker, at requested start plus the booking length'
);
select is(
  (select during from public.bookings where id = 'f3000000-0000-4000-8000-000000000001'),
  (select tstzrange(day0 + interval '1 day 13 hours', day0 + interval '1 day 15 hours') from fx),
  'AC8: the booking range is moved'
);
select ok(
  (select status = 'approved' and decided_at is not null from public.change_requests
   where id = 'f5000000-0000-4000-8000-000000000001'),
  'AC8: the request is approved with decided_at'
);
select results_eq(
  $$select action from public.audit_log
    where request_id = 'f5000000-0000-4000-8000-000000000001' and action <> 'request_created'$$,
  $$values ('assigned'::text)$$,
  'AC8: exactly one assigned audit row'
);

-- AC9: approving the same request again.
select is((select r->>'error' from res where name = 'r1_again'), 'request_not_open',
          'AC9: an already approved request gives request_not_open');

-- AC8: R2, scope with duration and tasks, with an override reason.
select ok((select (r->>'ok')::boolean from res where name = 'r2'), 'AC8: scope change returns ok true');
select results_eq(
  $$select worker_id, during from public.shifts
    where booking_id = 'f3000000-0000-4000-8000-000000000002' and status = 'active'$$,
  $$select 'e0000000-0000-4000-8000-000000000003'::uuid,
           tstzrange(day0 + interval '14 hours', day0 + interval '17 hours') from fx$$,
  'AC8: scope change gives one active shift from the booking start for the requested duration'
);
select results_eq(
  $$select during, tasks from public.bookings where id = 'f3000000-0000-4000-8000-000000000002'$$,
  $$select tstzrange(day0 + interval '14 hours', day0 + interval '17 hours'),
           array['perussiivous', 'ikkunanpesu'] from fx$$,
  'AC8: the booking range and tasks match the request'
);
select is(
  (select count(*) from public.audit_log
   where request_id = 'f5000000-0000-4000-8000-000000000002' and action = 'override_assigned'
     and details::text like '%Kiireellinen asiakas, ylitys hyvaksytty%'),
  1::bigint, 'AC8: one override_assigned audit row with the reason in details'
);
select is(
  (select count(*) from public.audit_log
   where request_id = 'f5000000-0000-4000-8000-000000000002' and action = 'assigned'),
  0::bigint, 'AC8: an override is not also logged as assigned'
);

-- AC8 edge: R3, awaiting_customer request with a blank reason.
select ok((select (r->>'ok')::boolean from res where name = 'r3'),
          'AC8 edge: a request awaiting the customer can be assigned');
select results_eq(
  $$select action from public.audit_log
    where request_id = 'f5000000-0000-4000-8000-000000000003' and action <> 'request_created'$$,
  $$values ('assigned'::text)$$,
  'AC8 edge: a blank override reason is logged as a plain assignment'
);
select is((select status from public.change_requests where id = 'f5000000-0000-4000-8000-000000000003'),
          'approved', 'AC8 edge: the awaiting request is approved');

-- AC8: seeded scenario 2, same worker extends its own shift.
select ok((select (r->>'ok')::boolean from res where name = 's2'),
          'AC8: assigning the worker who already holds the shift works (scenario 2)');
select results_eq(
  $$select sh.worker_id, sh.during from public.shifts sh join s2 on s2.booking_id = sh.booking_id
    where sh.status = 'active'$$,
  $$select worker_id, tstzrange(start_at, start_at + interval '180 minutes') from s2$$,
  'AC8: scenario 2 has one active shift for the same worker with the extended range'
);

-- AC9: R4 conflict leaves everything as it was.
select is((select r from res where name = 'r4'), '{"ok": false, "error": "conflict"}'::jsonb,
          'AC9: an overlapping worker gives ok false with error conflict');
select results_eq(
  $$select id, worker_id from public.shifts
    where booking_id = 'f3000000-0000-4000-8000-000000000004' and status = 'active'$$,
  $$values ('f4000000-0000-4000-8000-000000000004'::uuid, 'e0000000-0000-4000-8000-000000000001'::uuid)$$,
  'AC9: after a conflict the old shift is still the only active shift'
);
select results_eq(
  $$select during, tasks from public.bookings where id = 'f3000000-0000-4000-8000-000000000004'$$,
  $$select tstzrange(day0 + interval '3 days 10 hours', day0 + interval '3 days 12 hours'),
           array['perussiivous'] from fx$$,
  'AC9: after a conflict the booking is unchanged'
);
select ok(
  (select status = 'new' and decided_at is null from public.change_requests
   where id = 'f5000000-0000-4000-8000-000000000004'),
  'AC9: after a conflict the request is still new'
);
select is(
  (select count(*) from public.audit_log
   where request_id = 'f5000000-0000-4000-8000-000000000004' and action = 'assign_conflict'),
  1::bigint, 'AC9: one assign_conflict audit row'
);

-- AC9: other typed errors.
select is((select r->>'error' from res where name = 'missing_request'), 'request_not_found',
          'AC9: an unknown request gives request_not_found');
select is((select r->>'error' from res where name = 'rejected'), 'request_not_open',
          'AC9: a rejected request gives request_not_open');
select is((select r->>'error' from res where name = 'missing_worker'), 'worker_not_found',
          'AC9: an unknown worker gives worker_not_found');
select is((select r from res where name = 'cancelled_booking'), '{"ok": false, "error": "booking_not_open"}'::jsonb,
          'AC9: a request on a cancelled booking gives booking_not_open');
select is((select r from res where name = 'started_booking'), '{"ok": false, "error": "booking_not_open"}'::jsonb,
          'AC9: a request on a booking that has started gives booking_not_open');
select ok(
  not exists (select 1 from public.shifts
              where booking_id in ('f3000000-0000-4000-8000-000000000007', 'f3000000-0000-4000-8000-000000000008'))
  and (select bool_and(status = 'new' and decided_at is null) from public.change_requests
       where id in ('f5000000-0000-4000-8000-000000000006', 'f5000000-0000-4000-8000-000000000007')),
  'AC9: after booking_not_open no shift exists for the booking and the request is still new'
);

-- Plan 006 AC10 (BUG-002): a requested time that has passed cannot be assigned, even with an override.
select is((select r from res where name = 'time_passed'),
          '{"ok": false, "error": "requested_time_passed"}'::jsonb,
          '006 AC10: a requested start an hour ago gives requested_time_passed');
select is((select r from res where name = 'time_now'),
          '{"ok": false, "error": "requested_time_passed"}'::jsonb,
          '006 AC10: a requested start exactly now gives requested_time_passed');
select ok(
  not exists (select 1 from public.shifts
              where booking_id in ('f3000000-0000-4000-8000-000000000009', 'f3000000-0000-4000-8000-000000000010'))
  and (select during from public.bookings where id = 'f3000000-0000-4000-8000-000000000009')
      = (select tstzrange(day0 + interval '7 days 10 hours', day0 + interval '7 days 12 hours') from fx)
  and (select during from public.bookings where id = 'f3000000-0000-4000-8000-000000000010')
      = (select tstzrange(day0 + interval '8 days 10 hours', day0 + interval '8 days 12 hours') from fx),
  '006 AC10: after requested_time_passed no shift exists and the bookings are unchanged'
);
select ok(
  (select bool_and(status = 'new' and decided_at is null) from public.change_requests
   where id in ('f5000000-0000-4000-8000-000000000008', 'f5000000-0000-4000-8000-000000000009'))
  and not exists (select 1 from public.audit_log
                  where request_id in ('f5000000-0000-4000-8000-000000000008', 'f5000000-0000-4000-8000-000000000009')
                    and action <> 'request_created'),
  '006 AC10: after requested_time_passed the requests are still new with no decision audit row'
);

select * from finish();
rollback;
