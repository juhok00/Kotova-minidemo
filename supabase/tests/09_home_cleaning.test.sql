-- Plan 011: home cleaning. Vocabularies, regular visit generation, home demo data, RLS for
-- regular visits and the site-kind check on change requests.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- ---------------------------------------------------------------------------------------------
-- AC1: the SQL vocabularies are the same literal lists as in home-cleaning.test.ts.
-- ---------------------------------------------------------------------------------------------
select is(public.allowed_skills(),
  array['perus', 'ikkunat', 'lattiat', 'keittio', 'desinfiointi', 'kosteat_tilat'],
  'AC1: allowed_skills() in order');
select is(public.allowed_tasks(),
  array['perussiivous', 'ikkunanpesu', 'lattianhoito', 'keittiosiivous', 'tehodesinfiointi',
    'kylpyhuone_sauna', 'uuni_jaakaappi', 'kaappien_sisapinnat'],
  'AC1: allowed_tasks() in order');
select is(public.allowed_services(),
  array['kotisiivous', 'kertasiivous', 'muuttosiivous', 'ikkunanpesu', 'toimitilasiivous'],
  'AC1: allowed_services() in order');
select is(public.allowed_recurrences(), array['weekly', 'biweekly', 'every_4_weeks'],
  'AC1: allowed_recurrences() in order');
select is(public.tasks_for_site_kind('koti'),
  array['perussiivous', 'kylpyhuone_sauna', 'uuni_jaakaappi', 'ikkunanpesu', 'kaappien_sisapinnat'],
  'AC1: tasks_for_site_kind(koti) in order');
select is(public.tasks_for_site_kind('toimitila'),
  array['perussiivous', 'ikkunanpesu', 'lattianhoito', 'keittiosiivous', 'tehodesinfiointi'],
  'AC1: tasks_for_site_kind(toimitila) in order');

-- ---------------------------------------------------------------------------------------------
-- AC6: the seed builds without an exclusion conflict at four different reset times.
-- ---------------------------------------------------------------------------------------------
select lives_ok($$select public.seed_demo(timestamptz '2026-12-07 07:00 Europe/Helsinki')$$,
  'AC6: seed at Monday 7.00 has no conflict');
select lives_ok($$select public.seed_demo(timestamptz '2026-12-09 13:00 Europe/Helsinki')$$,
  'AC6: seed at Wednesday 13.00 has no conflict');
select lives_ok($$select public.seed_demo(timestamptz '2026-12-11 20:00 Europe/Helsinki')$$,
  'AC6: seed at Friday 20.00 has no conflict');
select lives_ok($$select public.seed_demo(timestamptz '2026-12-13 10:00 Europe/Helsinki')$$,
  'AC6: seed at Sunday 10.00 has no conflict');

-- ---------------------------------------------------------------------------------------------
-- AC4, AC5: the household data and the generated regular bookings, for one seed time.
-- ---------------------------------------------------------------------------------------------
create function pg_temp.home_checks(p_now timestamptz, p_label text) returns setof text
language plpgsql as $$
declare
  v_day date := (p_now at time zone 'Europe/Helsinki')::date;
begin
  perform public.seed_demo(p_now);

  return next is(
    (select count(*) from (
       select customer_id from public.sites where kind = 'koti'
       group by customer_id having count(*) = 1) c),
    8::bigint,
    p_label || ': AC4 8 household customers have exactly one koti site each');
  return next ok((select count(*) from public.regular_visits) >= 8,
    p_label || ': AC4 at least 8 regular visits');
  return next ok(
    exists (select 1 from public.bookings where regular_visit_id is not null)
    and not exists (select 1 from public.bookings
                    where regular_visit_id is not null and service <> 'kotisiivous'),
    p_label || ': AC4 generated bookings exist and are all kotisiivous');
  return next is(
    (select count(*) from public.bookings b
     join public.regular_visits v on v.id = b.regular_visit_id
     where (select count(*) from public.shifts s
            where s.booking_id = b.id and s.status = 'active') <> 1
        or not exists (select 1 from public.shifts s
                       where s.booking_id = b.id and s.status = 'active'
                         and s.worker_id = v.worker_id and s.during = b.during)),
    0::bigint,
    p_label || ': AC4 every generated booking has exactly one active shift for the visit''s cleaner');
  return next is(
    (select count(*) from (
       select b.regular_visit_id,
              (lower(b.during) at time zone 'Europe/Helsinki')::date as d,
              lag((lower(b.during) at time zone 'Europe/Helsinki')::date)
                over (partition by b.regular_visit_id order by lower(b.during)) as prev
       from public.bookings b where b.regular_visit_id is not null) x
     join public.regular_visits v on v.id = x.regular_visit_id
     where x.prev is not null
       and x.d - x.prev <> case v.recurrence when 'weekly' then 7 when 'biweekly' then 14 else 28 end),
    0::bigint,
    p_label || ': AC4 consecutive dates of a visit are 7, 14 or 28 days apart by recurrence');
  return next is(
    (select count(*) from public.bookings b
     join public.regular_visits v on v.id = b.regular_visit_id
     where extract(isodow from lower(b.during) at time zone 'Europe/Helsinki') <> v.iso_weekday
        or (lower(b.during) at time zone 'Europe/Helsinki')::time <> v.start_local
        or upper(b.during) - lower(b.during) <> make_interval(mins => v.duration_minutes)),
    0::bigint,
    p_label || ': AC4 every generated booking is on the visit''s weekday, local start time and length');
  return next is(
    (select count(*) from public.regular_visits v
     cross join lateral (
       select min((lower(b.during) at time zone 'Europe/Helsinki')::date) as first_day,
              max((lower(b.during) at time zone 'Europe/Helsinki')::date) as last_day,
              count(*) as n
       from public.bookings b where b.regular_visit_id = v.id) g
     cross join lateral (
       select case v.recurrence when 'weekly' then 7 when 'biweekly' then 14 else 28 end as step) s
     where g.n < 2
        or g.first_day <> v.starts_on
        or g.first_day not between v_day - 28 and v_day - 22
        or g.last_day > v_day + 42
        or g.last_day <= v_day + 42 - s.step),
    0::bigint,
    p_label || ': AC4 each visit starts at starts_on in the first week of D-28 and runs to the last date up to D+42');

  return next results_eq(
    format($q$select b.service from public.bookings b join public.sites s on s.id = b.site_id
              where s.kind = 'koti' and b.regular_visit_id is null and lower(b.during) > %L
              order by b.service$q$, p_now),
    $q$values ('ikkunanpesu'::text), ('kertasiivous'), ('muuttosiivous')$q$,
    p_label || ': AC5 the one-off home bookings are Ikkunanpesu, Kertasiivous and Muuttosiivous, in the future');
  return next is(
    (select count(*) from public.bookings b join public.sites s on s.id = b.site_id
     where (s.kind = 'toimitila') <> (b.service = 'toimitilasiivous')),
    0::bigint,
    p_label || ': AC5 toimitilasiivous bookings are exactly the bookings at toimitila sites');
end;
$$;

-- A spring seed: the window (D-28 to D+42) contains the DST change of 28.3.2027.
select * from pg_temp.home_checks(timestamptz '2027-03-15 10:00 Europe/Helsinki', 'DST');
select ok(
  exists (
    select 1 from public.bookings b where b.regular_visit_id is not null
    group by b.regular_visit_id
    having count(distinct (lower(b.during) at time zone 'UTC')::time) = 2),
  'DST: AC4 a visit has bookings on both sides of the DST change (same local time, other UTC time)');

-- The current time last: the RLS and trigger checks below compare with now().
select * from pg_temp.home_checks(now(), 'now');
select public.ensure_demo_users();

-- ---------------------------------------------------------------------------------------------
-- AC7: regular_visits is for the supervisor; customers get only their own schedules.
-- ---------------------------------------------------------------------------------------------
select is(
  (select proargnames from pg_proc where oid = 'public.my_booking_recurrences()'::regprocedure),
  array['booking_id', 'recurrence', 'iso_weekday', 'start_local'],
  'AC7: my_booking_recurrences() returns booking, recurrence, weekday and time, no cleaner');

-- Expected values, computed as postgres before switching roles.
select set_config('test.c3_regular', (
  select count(*)::text from public.bookings b join public.sites s on s.id = b.site_id
  where s.customer_id = 'c0000000-0000-4000-8000-000000000003' and b.regular_visit_id is not null),
  true);
select set_config('test.c3_bookings', (
  select count(*)::text from public.bookings b join public.sites s on s.id = b.site_id
  where s.customer_id = 'c0000000-0000-4000-8000-000000000003'), true);
select set_config('test.visits', (select count(*)::text from public.regular_visits), true);
-- A future home booking of customer 3 and a future office booking of customer 1, neither with a
-- request yet.
select set_config('test.home_booking', (
  select b.id::text from public.bookings b
  where b.site_id = 'b0000000-0000-4000-8000-000000000008' and lower(b.during) > now() + interval '2 days'
  order by lower(b.during) limit 1), true);
select set_config('test.office_booking', (
  select b.id::text from public.bookings b
  where b.site_id = 'b0000000-0000-4000-8000-000000000002' and lower(b.during) > now() + interval '2 days'
    and not exists (select 1 from public.change_requests r where r.booking_id = b.id)
  order by lower(b.during) limit 1), true);

-- As customer 3 (Kotiasiakas).
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000004","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000003"}}',
  true);
select is((select count(*) from public.regular_visits), 0::bigint,
  'AC7: customer 3 cannot select regular_visits');
select is((select count(*) from public.my_booking_recurrences()),
  current_setting('test.c3_regular')::bigint,
  'AC7: customer 3 gets a schedule row for each of its own regular bookings');
select results_eq(
  $$select distinct recurrence, iso_weekday, start_local from public.my_booking_recurrences()$$,
  $$values ('weekly'::text, 2, time '09:00')$$,
  'AC7: customer 3 schedule is weekly on Tuesday at 9.00');
select results_eq(
  $$select id from public.sites$$,
  $$values ('b0000000-0000-4000-8000-000000000008'::uuid)$$,
  'AC7: customer 3 reads only its own home');
select is((select count(*) from public.bookings), current_setting('test.c3_bookings')::bigint,
  'AC7: customer 3 reads exactly its own bookings');

-- AC8: the trigger rejects tasks outside the site's kind.
select throws_ok(
  format($$insert into public.change_requests (booking_id, kind, requested_tasks)
           values (%L, 'scope', array['perussiivous', 'lattianhoito'])$$,
         current_setting('test.home_booking')),
  '23514', null,
  'AC8: a business task on a home booking is rejected by the trigger');
select lives_ok(
  format($$insert into public.change_requests (booking_id, kind, requested_tasks)
           values (%L, 'scope', array['perussiivous', 'kylpyhuone_sauna'])$$,
         current_setting('test.home_booking')),
  'AC8: home tasks on a home booking are accepted');
reset role;

-- As customer 1 (business customer).
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"customer","customer_id":"c0000000-0000-4000-8000-000000000001"}}',
  true);
select is((select count(*) from public.regular_visits), 0::bigint,
  'AC7: customer 1 cannot select regular_visits');
select is((select count(*) from public.my_booking_recurrences()), 0::bigint,
  'AC7: customer 1 gets no schedules (none of customer 3''s)');
select throws_ok(
  format($$insert into public.change_requests (booking_id, kind, requested_tasks)
           values (%L, 'scope', array['perussiivous', 'kylpyhuone_sauna'])$$,
         current_setting('test.office_booking')),
  '23514', null,
  'AC8: a home task on a business booking is rejected by the trigger');
reset role;

-- As the supervisor.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);
select is((select count(*) from public.regular_visits), current_setting('test.visits')::bigint,
  'AC7: the supervisor reads every regular visit');
reset role;

select * from finish();
rollback;
