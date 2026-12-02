-- Plan 006 AC7: reject_request rejects an open request with a reason the customer sees.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- Fixtures 70 days ahead (Helsinki midnight), where the seed has no shifts.
create temp table fx as
select ((now() at time zone 'Europe/Helsinki')::date + 70)::timestamp at time zone 'Europe/Helsinki' as day0;

create temp table res (name text primary key, r jsonb);
grant select, insert on res to authenticated;
grant select on fx to authenticated;

-- Bookings at site 2 (customer 1): 1 to 3 in the future, 4 started an hour ago.
insert into public.bookings (id, site_id, during, tasks)
select v.id::uuid, 'b0000000-0000-4000-8000-000000000002', tstzrange(day0 + v.s, day0 + v.e), array['perussiivous']
from fx, (values
  ('f7000000-0000-4000-8000-000000000001', interval '10 hours', interval '12 hours'),
  ('f7000000-0000-4000-8000-000000000002', interval '1 day 10 hours', interval '1 day 12 hours'),
  ('f7000000-0000-4000-8000-000000000003', interval '2 days 10 hours', interval '2 days 12 hours')
) as v(id, s, e);
insert into public.bookings (id, site_id, during, tasks) values
  ('f7000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000002',
   tstzrange(now() - interval '1 hour', now() + interval '1 hour'), array['perussiivous']);

-- Booking 1 has a shift, so we can check a rejection leaves it alone.
insert into public.shifts (id, worker_id, booking_id, during)
select 'f8000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', id, during
from public.bookings where id = 'f7000000-0000-4000-8000-000000000001';

-- R1 new, R2 awaiting_customer, R3 approved, R4 new on the started booking.
insert into public.change_requests (id, booking_id, kind, requested_start)
select v.id::uuid, v.bid::uuid, 'move', day0 + v.st
from fx, (values
  ('f9000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-000000000001', interval '5 days 10 hours'),
  ('f9000000-0000-4000-8000-000000000002', 'f7000000-0000-4000-8000-000000000002', interval '6 days 10 hours'),
  ('f9000000-0000-4000-8000-000000000003', 'f7000000-0000-4000-8000-000000000003', interval '7 days 10 hours'),
  ('f9000000-0000-4000-8000-000000000004', 'f7000000-0000-4000-8000-000000000004', interval '8 days 10 hours')
) as v(id, bid, st);
update public.change_requests set status = 'awaiting_customer' where id = 'f9000000-0000-4000-8000-000000000002';
update public.change_requests set status = 'approved', decided_at = now() where id = 'f9000000-0000-4000-8000-000000000003';

-- AC7: callers without the supervisor role are refused.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000001"}}',
  true);
select throws_ok(
  $$select public.reject_request('f9000000-0000-4000-8000-000000000001', 'Asiakas yritti')$$,
  '42501', null, 'AC7: a customer calling reject_request gets 42501'
);
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok(
  $$select public.reject_request('f9000000-0000-4000-8000-000000000001', 'Anonyymi')$$,
  '42501', null, 'AC7: anon cannot execute reject_request'
);
reset role;

-- Act as the supervisor.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);

insert into res values ('empty', public.reject_request('f9000000-0000-4000-8000-000000000001', ''));
insert into res values ('spaces', public.reject_request('f9000000-0000-4000-8000-000000000001', '   '));
insert into res values ('null', public.reject_request('f9000000-0000-4000-8000-000000000001', null));
insert into res values ('too_long', public.reject_request('f9000000-0000-4000-8000-000000000001', repeat('a', 1001)));
insert into res values ('missing', public.reject_request('f9000000-0000-4000-8000-0000000000ff', 'Syy'));
insert into res values ('approved', public.reject_request('f9000000-0000-4000-8000-000000000003', 'Syy'));
insert into res values ('r1', public.reject_request('f9000000-0000-4000-8000-000000000001', '  Ei vapaita tekijoita  '));
insert into res values ('r1_again', public.reject_request('f9000000-0000-4000-8000-000000000001', 'Toinen kerta'));
insert into res values ('r2', public.reject_request('f9000000-0000-4000-8000-000000000002', repeat('b', 1000)));
insert into res values ('r4', public.reject_request('f9000000-0000-4000-8000-000000000004', 'Alkanut jo'));

reset role;

-- AC7: reason validation.
select is((select r from res where name = 'empty'), '{"ok": false, "error": "reason_required"}'::jsonb,
          'AC7: an empty reason gives reason_required');
select is((select r from res where name = 'spaces'), '{"ok": false, "error": "reason_required"}'::jsonb,
          'AC7: a reason of only spaces gives reason_required');
select is((select r from res where name = 'null'), '{"ok": false, "error": "reason_required"}'::jsonb,
          'AC7 edge: a null reason gives reason_required');
select is((select r from res where name = 'too_long'), '{"ok": false, "error": "reason_required"}'::jsonb,
          'AC7: a 1001 char reason gives reason_required');

-- AC7: request lookups.
select is((select r->>'error' from res where name = 'missing'), 'request_not_found',
          'AC7 edge: an unknown request gives request_not_found');
select is((select r from res where name = 'approved'), '{"ok": false, "error": "request_not_open"}'::jsonb,
          'AC7: an approved request gives request_not_open');
select ok(
  (select status = 'approved' and decision_reason is null from public.change_requests
   where id = 'f9000000-0000-4000-8000-000000000003'),
  'AC7: the approved request is unchanged'
);

-- AC7: R1 rejected once, with the trimmed reason.
select is((select r from res where name = 'r1'), '{"ok": true}'::jsonb, 'AC7: an open request returns ok true');
select ok(
  (select status = 'rejected' and decision_reason = 'Ei vapaita tekijoita' and decided_at is not null
   from public.change_requests where id = 'f9000000-0000-4000-8000-000000000001'),
  'AC7: the request is rejected with the trimmed reason and decided_at'
);
select results_eq(
  $$select action, details->>'reason' from public.audit_log
    where request_id = 'f9000000-0000-4000-8000-000000000001' and action <> 'request_created'$$,
  $$values ('rejected'::text, 'Ei vapaita tekijoita'::text)$$,
  'AC7: exactly one rejected audit row with the trimmed reason (failed attempts log nothing)'
);
select results_eq(
  $$select sh.status, sh.worker_id, sh.during = b.during, b.status
    from public.shifts sh join public.bookings b on b.id = sh.booking_id
    where sh.id = 'f8000000-0000-4000-8000-000000000001'$$,
  $$select 'active'::text, 'e0000000-0000-4000-8000-000000000001'::uuid, true, 'scheduled'::text$$,
  'AC7: the shift and the booking are unchanged'
);
select is(
  (select during from public.bookings where id = 'f7000000-0000-4000-8000-000000000001'),
  (select tstzrange(day0 + interval '10 hours', day0 + interval '12 hours') from fx),
  'AC7: the booking range is unchanged'
);
select is((select r from res where name = 'r1_again'), '{"ok": false, "error": "request_not_open"}'::jsonb,
          'AC7: rejecting an already rejected request gives request_not_open');

-- AC7, AC9: an awaiting_customer request and a request on a started booking can be rejected.
select ok(
  (select (r->>'ok')::boolean from res where name = 'r2')
  and (select status = 'rejected' and length(decision_reason) = 1000 from public.change_requests
       where id = 'f9000000-0000-4000-8000-000000000002'),
  'AC7: an awaiting_customer request is rejected, a 1000 char reason is accepted'
);
select ok(
  (select (r->>'ok')::boolean from res where name = 'r4')
  and (select status = 'rejected' from public.change_requests where id = 'f9000000-0000-4000-8000-000000000004'),
  'AC9: a new request on a booking that has started can be rejected'
);

select * from finish();
rollback;
