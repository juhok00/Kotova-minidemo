-- AC2: the exclusion constraint blocks overlapping active shifts per worker.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

-- Fixture far in the future so seeded shifts never overlap it.
create temp table fx as
select (date_trunc('day', now()) + interval '400 days') as day0;

insert into public.bookings (id, site_id, during, tasks)
select 'f0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002',
       tstzrange(day0 + interval '10 hours', day0 + interval '14 hours'), array['perussiivous']
from fx;

insert into public.shifts (id, worker_id, booking_id, during)
select 'f1000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001',
       'f0000000-0000-4000-8000-000000000001',
       tstzrange(day0 + interval '10 hours', day0 + interval '12 hours')
from fx;

select throws_ok(
  $$insert into public.shifts (worker_id, booking_id, during)
    select 'e0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001',
           tstzrange(day0 + interval '11 hours', day0 + interval '13 hours') from fx$$,
  '23P01',
  null,
  'AC2: overlapping active shifts for the same worker are rejected'
);

select lives_ok(
  $$insert into public.shifts (worker_id, booking_id, during)
    select 'e0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001',
           tstzrange(day0 + interval '12 hours', day0 + interval '14 hours') from fx$$,
  'AC2: touching ranges [10,12) and [12,14) are allowed'
);

select lives_ok(
  $$insert into public.shifts (worker_id, booking_id, during)
    select 'e0000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000001',
           tstzrange(day0 + interval '10 hours', day0 + interval '12 hours') from fx$$,
  'AC2: the same range for a different worker is allowed'
);

update public.shifts set status = 'cancelled' where id = 'f1000000-0000-4000-8000-000000000001';

select lives_ok(
  $$insert into public.shifts (worker_id, booking_id, during)
    select 'e0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001',
           tstzrange(day0 + interval '10 hours', day0 + interval '12 hours') from fx$$,
  'AC2: overlapping a cancelled shift is allowed'
);

select throws_ok(
  $$update public.shifts set status = 'active' where id = 'f1000000-0000-4000-8000-000000000001'$$,
  '23P01',
  null,
  'AC2: re-activating a cancelled shift that now overlaps is rejected'
);

select * from finish();
rollback;
