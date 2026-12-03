-- AC10: seed_demo(p_now) builds the four demo scenarios relative to p_now.
-- Each fact is checked for several reset times: a weekday morning, just before midnight, an evening,
-- the Friday before the spring and the autumn DST change, and now().
begin;
create extension if not exists pgtap with schema extensions;
select plan(156);

-- Helsinki local helpers.
create function pg_temp.at_local(p_day date, p_time time) returns timestamptz
language sql immutable as $$ select (p_day + p_time) at time zone 'Europe/Helsinki' $$;

create function pg_temp.local_time(p_ts timestamptz) returns time
language sql immutable as $$ select (p_ts at time zone 'Europe/Helsinki')::time $$;

-- Task to skill, as described in the project plan (the TS map in 003 must match this). Since
-- plan 012 window washing and the home tasks need only the basic skill.
create function pg_temp.skills_for(p_tasks text[]) returns text[]
language sql immutable as $$
  select coalesce(array_agg(distinct case t
    when 'perussiivous' then 'perus'
    when 'ikkunanpesu' then 'perus'
    when 'kylpyhuone_sauna' then 'perus'
    when 'uuni_jaakaappi' then 'perus'
    when 'kaappien_sisapinnat' then 'perus'
    when 'lattianhoito' then 'lattiat'
    when 'keittiosiivous' then 'keittio'
    when 'tehodesinfiointi' then 'desinfiointi' end), '{}')
  from unnest(p_tasks) as t
$$;

-- Weekly pattern covers the whole range (one local day), and no absence overlaps it.
create function pg_temp.pattern_ok(p_worker uuid, p_range tstzrange) returns boolean
language sql stable as $$
  select exists (
      select 1 from public.worker_availability a
      where a.worker_id = p_worker
        and a.iso_weekday = extract(isodow from lower(p_range) at time zone 'Europe/Helsinki')
        and (lower(p_range) at time zone 'Europe/Helsinki')::date = (upper(p_range) at time zone 'Europe/Helsinki')::date
        and a.start_local <= pg_temp.local_time(lower(p_range))
        and a.end_local >= pg_temp.local_time(upper(p_range)))
    and not exists (
      select 1 from public.absences ab where ab.worker_id = p_worker and ab.during && p_range)
$$;

-- An active shift of the worker overlaps the range, ignoring shifts of one booking.
create function pg_temp.has_overlap(p_worker uuid, p_range tstzrange, p_ignore_booking uuid) returns boolean
language sql stable as $$
  select exists (
    select 1 from public.shifts s
    where s.worker_id = p_worker and s.status = 'active' and s.during && p_range
      and s.booking_id is distinct from p_ignore_booking)
$$;

-- Active shift minutes in the ISO week (Helsinki) that contains p_at, ignoring shifts of one booking.
create function pg_temp.week_minutes(p_worker uuid, p_at timestamptz, p_ignore_booking uuid) returns numeric
language sql stable as $$
  select coalesce(sum(extract(epoch from upper(s.during) - lower(s.during)) / 60), 0)
  from public.shifts s
  where s.worker_id = p_worker and s.status = 'active'
    and s.booking_id is distinct from p_ignore_booking
    and date_trunc('week', lower(s.during) at time zone 'Europe/Helsinki')
        = date_trunc('week', p_at at time zone 'Europe/Helsinki')
$$;

-- The scenario request at a site, with its booking.
create function pg_temp.scenario(p_site int, p_kind text)
returns table (request_id uuid, booking_id uuid, start_at timestamptz, end_at timestamptz, tasks text[],
               customer_id uuid, requested_start timestamptz, requested_duration int, requested_tasks text[],
               urgency text, booking_status text)
language sql stable as $$
  select r.id, b.id, lower(b.during), upper(b.during), b.tasks, r.customer_id, r.requested_start,
         r.requested_duration_minutes, r.requested_tasks, r.urgency_at_creation, b.status
  from public.change_requests r
  join public.bookings b on b.id = r.booking_id
  where b.site_id = ('b0000000-0000-4000-8000-00000000000' || p_site)::uuid
    and r.kind = p_kind and r.status = 'new'
$$;

-- All facts for one reset time. 26 facts.
create function pg_temp.facts(p_now timestamptz) returns table (fact text, passed boolean)
language plpgsql as $$
declare
  d date := (p_now at time zone 'Europe/Helsinki')::date;
  t timestamptz := to_timestamp(ceil(extract(epoch from p_now) / 1800) * 1800);
  s1 record; s2 record; s3 record; s4 record;
  r1 tstzrange; r2 tstzrange; r3 tstzrange; r4 tstzrange;
  w2 uuid; w3 uuid;
begin
  perform public.seed_demo(p_now);

  select * into s1 from pg_temp.scenario(1, 'move');
  select * into s2 from pg_temp.scenario(2, 'scope');
  select * into s3 from pg_temp.scenario(3, 'scope');
  select * into s4 from pg_temp.scenario(4, 'scope');
  r1 := tstzrange(s1.requested_start, s1.requested_start + coalesce(s1.requested_duration, 180) * interval '1 minute');
  r2 := tstzrange(s2.start_at, s2.start_at + s2.requested_duration * interval '1 minute');
  r3 := tstzrange(s3.start_at, s3.start_at + s3.requested_duration * interval '1 minute');
  r4 := tstzrange(s4.start_at, s4.start_at + coalesce(s4.requested_duration, 180) * interval '1 minute');
  select worker_id into w2 from public.shifts where booking_id = s2.booking_id and status = 'active';
  select worker_id into w3 from public.shifts where booking_id = s3.booking_id and status = 'active';

  -- Shape of the seed.
  fact := 'the sites cover 4 areas (S3 travel buffer relies on areas differing)';
  passed := (select count(distinct area) from public.sites) = 4;
  return next;
  fact := 'exactly 4 open requests, one per scenario';
  passed := (select count(*) from public.change_requests where status in ('new', 'awaiting_customer')) = 4
        and s1.request_id is not null and s2.request_id is not null
        and s3.request_id is not null and s4.request_id is not null;
  return next;

  -- Scenario 1: advance move, clear best candidate.
  fact := 'S1 booking is D+3 09:00 to 12:00 Helsinki, scheduled, customer 1, with one active shift';
  passed := s1.start_at = pg_temp.at_local(d + 3, '09:00') and s1.end_at = pg_temp.at_local(d + 3, '12:00')
        and s1.booking_status = 'scheduled' and s1.customer_id = 'c0000000-0000-4000-8000-000000000001'
        and (select count(*) from public.shifts where booking_id = s1.booking_id and status = 'active') = 1;
  return next;
  fact := 'S1 move request asks for D+4 13:00, keeps 3 h, is advance';
  passed := s1.requested_start = pg_temp.at_local(d + 4, '13:00')
        and coalesce(s1.requested_duration, 180) = 180 and s1.urgency = 'advance';
  return next;
  fact := 'S1 a worker with hygieniapassi and the skills is free at the new time and has worked at site 1';
  passed := exists (
    select 1 from public.workers w
    where 'hygieniapassi' = any (w.qualifications)
      and pg_temp.skills_for(coalesce(s1.requested_tasks, s1.tasks)) <@ w.skills
      and pg_temp.pattern_ok(w.id, r1) and not pg_temp.has_overlap(w.id, r1, s1.booking_id)
      and exists (select 1 from public.shifts sh join public.bookings b on b.id = sh.booking_id
                  where sh.worker_id = w.id and sh.status = 'active' and upper(sh.during) <= p_now
                    and b.site_id = 'b0000000-0000-4000-8000-000000000001'));
  return next;
  fact := 'S1 a worker without hygieniapassi has the skills and is free at the new time';
  passed := exists (
    select 1 from public.workers w
    where not ('hygieniapassi' = any (w.qualifications))
      and pg_temp.skills_for(coalesce(s1.requested_tasks, s1.tasks)) <@ w.skills
      and pg_temp.pattern_ok(w.id, r1) and not pg_temp.has_overlap(w.id, r1, s1.booking_id));
  return next;
  fact := 'S1 a worker has an absence covering the new time';
  passed := exists (select 1 from public.absences where during @> r1);
  return next;

  -- Scenario 2: short notice, current cleaner absorbs the extension.
  fact := 'S2 booking starts at or after T+4h, under 24 h ahead, customer 1';
  passed := s2.start_at >= t + interval '4 hours' and s2.start_at < p_now + interval '24 hours'
        and s2.customer_id = 'c0000000-0000-4000-8000-000000000001';
  return next;
  fact := 'S2 booking starts inside 07:00 to 17:00 Helsinki, exactly at T+4h when that is in working hours';
  passed := pg_temp.local_time(s2.start_at) between '07:00' and '17:00'
        and (s2.start_at = t + interval '4 hours'
             or not pg_temp.local_time(t + interval '4 hours') between '07:00' and '17:00');
  return next;
  fact := 'S2 booking lasts 2 h with one active shift; request extends it to 180 min, short_notice';
  passed := s2.end_at - s2.start_at = interval '2 hours' and w2 is not null
        and s2.requested_duration = 180 and s2.urgency = 'short_notice';
  return next;
  fact := 'S2 assigned worker has no other shift from start to start + 3 h 30 min';
  passed := not pg_temp.has_overlap(w2, tstzrange(s2.start_at, s2.start_at + interval '210 minutes'), s2.booking_id);
  return next;
  fact := 'S2 assigned worker has the skills, the weekly pattern and no absence for the extended range';
  passed := (select pg_temp.skills_for(coalesce(s2.requested_tasks, s2.tasks)) <@ skills from public.workers where id = w2)
        and pg_temp.pattern_ok(w2, r2);
  return next;
  fact := 'S2 assigned worker stays within contract minutes in that ISO week with the extension';
  passed := pg_temp.week_minutes(w2, s2.start_at, s2.booking_id) + 180
            <= (select contract_minutes_per_week from public.workers where id = w2);
  return next;

  -- Scenario 3: short notice, replacement from the reserve.
  fact := 'S3 booking starts at or after T+5h, under 24 h ahead, customer 2';
  passed := s3.start_at >= t + interval '5 hours' and s3.start_at < p_now + interval '24 hours'
        and s3.customer_id = 'c0000000-0000-4000-8000-000000000002';
  return next;
  fact := 'S3 booking starts inside 07:00 to 17:00 Helsinki, exactly at T+5h when that is in working hours';
  passed := pg_temp.local_time(s3.start_at) between '07:00' and '17:00'
        and (s3.start_at = t + interval '5 hours'
             or not pg_temp.local_time(t + interval '5 hours') between '07:00' and '17:00');
  return next;
  fact := 'S3 booking lasts 2 h with one active shift; request extends it to 180 min, short_notice';
  passed := s3.end_at - s3.start_at = interval '2 hours' and w3 is not null
        and s3.requested_duration = 180 and s3.urgency = 'short_notice';
  return next;
  fact := 'S3 assigned worker''s next shift starts 75 min after the original end, in a different area';
  passed := (select lower(sh.during) = s3.end_at + interval '75 minutes'
                    and st.area <> (select area from public.sites where id = 'b0000000-0000-4000-8000-000000000003')
             from public.shifts sh
             join public.bookings b on b.id = sh.booking_id
             join public.sites st on st.id = b.site_id
             where sh.worker_id = w3 and sh.status = 'active' and lower(sh.during) >= s3.end_at
             order by lower(sh.during) limit 1);
  return next;
  fact := 'S3 another worker has a reserve slot covering the extended range, the skills and no clash';
  passed := exists (
    select 1 from public.workers w
    where w.id <> w3
      and exists (select 1 from public.reserve_slots rs where rs.worker_id = w.id and rs.during @> r3)
      and pg_temp.skills_for(coalesce(s3.requested_tasks, s3.tasks)) <@ w.skills
      and not pg_temp.has_overlap(w.id, r3, s3.booking_id)
      and not exists (select 1 from public.absences ab where ab.worker_id = w.id and ab.during && r3));
  return next;
  fact := 'S3 that reserve worker is already above contract minutes in that ISO week';
  passed := exists (
    select 1 from public.workers w
    where w.id <> w3
      and exists (select 1 from public.reserve_slots rs where rs.worker_id = w.id and rs.during @> r3)
      and pg_temp.week_minutes(w.id, s3.start_at, s3.booking_id) > w.contract_minutes_per_week);
  return next;

  -- Scenario 4: exception, both qualified cleaners are near-matches.
  fact := 'S4 booking is D+2 10:00 to 13:00 Helsinki, scheduled, customer 2';
  passed := s4.start_at = pg_temp.at_local(d + 2, '10:00') and s4.end_at = pg_temp.at_local(d + 2, '13:00')
        and s4.booking_status = 'scheduled' and s4.customer_id = 'c0000000-0000-4000-8000-000000000002';
  return next;
  fact := 'S4 scope request adds tehodesinfiointi, advance';
  passed := 'tehodesinfiointi' = any (s4.requested_tasks) and not ('tehodesinfiointi' = any (s4.tasks))
        and s4.urgency = 'advance';
  return next;
  fact := 'S4 exactly two workers have desinfiointi and rokotussuoja_48';
  passed := (select count(*) from public.workers
             where 'desinfiointi' = any (skills) and 'rokotussuoja_48' = any (qualifications)) = 2;
  return next;
  fact := 'S4 one of them has an overlapping active shift';
  passed := exists (
    select 1 from public.workers w
    where 'desinfiointi' = any (w.skills) and 'rokotussuoja_48' = any (w.qualifications)
      and pg_temp.has_overlap(w.id, r4, s4.booking_id));
  return next;
  fact := 'S4 the other is free but would go over contract minutes with no reserve slot';
  passed := exists (
    select 1 from public.workers w
    where 'desinfiointi' = any (w.skills) and 'rokotussuoja_48' = any (w.qualifications)
      and not pg_temp.has_overlap(w.id, r4, s4.booking_id)
      and pg_temp.pattern_ok(w.id, r4)
      and pg_temp.week_minutes(w.id, s4.start_at, s4.booking_id)
          + extract(epoch from upper(r4) - lower(r4)) / 60 > w.contract_minutes_per_week
      and not exists (select 1 from public.reserve_slots rs where rs.worker_id = w.id and rs.during @> r4));
  return next;
  fact := 'S4 one of them has weekly availability on a day in the next 3 days after the booking';
  passed := exists (
    select 1 from public.workers w join public.worker_availability a on a.worker_id = w.id
    where 'desinfiointi' = any (w.skills) and 'rokotussuoja_48' = any (w.qualifications)
      and a.iso_weekday in (extract(isodow from d + 3), extract(isodow from d + 4), extract(isodow from d + 5)));
  return next;

  -- Urgency split relative to the reset time.
  fact := 'S1 and S4 start more than 24 h after the reset, S2 and S3 less';
  passed := s1.start_at > p_now + interval '24 hours' and s4.start_at > p_now + interval '24 hours'
        and s2.start_at < p_now + interval '24 hours' and s3.start_at < p_now + interval '24 hours';
  return next;
end $$;

create temp table reset_times (label text, at timestamptz);
insert into reset_times values
  ('weekday morning', '2026-03-11 10:07 Europe/Helsinki'),
  ('just before midnight', '2026-06-10 23:50 Europe/Helsinki'),
  ('evening', '2026-09-15 18:20 Europe/Helsinki'),
  ('Friday before spring DST', '2026-03-27 21:40 Europe/Helsinki'),
  ('Friday before autumn DST', '2026-10-23 16:45 Europe/Helsinki'),
  ('now', now());

select ok(coalesce(f.passed, false), format('AC10 [%s]: %s', rt.label, f.fact))
from reset_times rt, lateral pg_temp.facts(rt.at) f;

select * from finish();
rollback;
