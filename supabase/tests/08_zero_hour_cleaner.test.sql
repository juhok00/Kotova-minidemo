-- Plan 008 AC10: the seed has the zero-hour cleaner Oona Rinne (13 cleaners since plan 011, which
-- added three home cleaners).
-- Checked for a winter reset time and for the Friday before the spring DST change, so that the
-- reserve slot on D+5 is in Helsinki local time on both sides of the change.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

create function pg_temp.oona_checks(p_now timestamptz, p_label text) returns setof text
language plpgsql as $$
declare
  v_oona constant uuid := 'e0000000-0000-4000-8000-000000000010';
  v_day date := (p_now at time zone 'Europe/Helsinki')::date;
begin
  perform public.seed_demo(p_now);

  return next is((select count(*) from public.workers), 13::bigint,
    p_label || ': the seed has 13 cleaners');
  return next results_eq(
    format($q$select name, contract_minutes_per_week, skills, qualifications
              from public.workers where id = %L$q$, v_oona),
    $q$values ('Oona Rinne'::text, 0, array['perus', 'ikkunat']::text[], '{}'::text[])$q$,
    p_label || ': Oona Rinne has a zero-hour contract, perus and ikkunat, no qualifications');
  return next results_eq(
    format($q$select (lower(during) at time zone 'Europe/Helsinki'),
                     (upper(during) at time zone 'Europe/Helsinki')
              from public.reserve_slots where worker_id = %L$q$, v_oona),
    format($q$values (%L::timestamp, %L::timestamp)$q$,
           (v_day + 5) + time '08:00', (v_day + 5) + time '16:00'),
    p_label || ': exactly one reserve slot, D+5 8.00 - 16.00 Helsinki time');
  return next results_eq(
    format($q$select count(*), min(start_local), max(end_local)
              from public.worker_availability where worker_id = %L$q$, v_oona),
    $q$values (7::bigint, time '07:00', time '21:00')$q$,
    p_label || ': available every day 7.00 - 21.00');
  return next is(
    (select count(*) from public.worker_availability where worker_id = v_oona
     and (start_local <> time '07:00' or end_local <> time '21:00')),
    0::bigint,
    p_label || ': every availability row is 7.00 - 21.00');
end $$;

select * from pg_temp.oona_checks('2026-12-02 10:00+02', 'winter Wednesday');
select * from pg_temp.oona_checks('2027-03-26 10:00+02', 'Friday before spring DST');

select * from finish();
rollback;
