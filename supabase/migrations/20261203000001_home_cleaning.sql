-- Plan 011: home cleaning. Site kind and type, service type per booking, home tasks and the
-- kosteat_tilat skill, regular visits (vakiokäynti) with a generator, a fourth demo user
-- ("Kotiasiakas") and household demo data. The business sites and the four scenarios are
-- unchanged.

-- ---------------------------------------------------------------------------------------------
-- Vocabularies. They must stay identical to the TypeScript lists in features/matching/types.ts
-- and tasks.ts: a change to one needs the same change in the other. New values are appended,
-- so the existing order does not change.
-- ---------------------------------------------------------------------------------------------

create or replace function public.allowed_skills() returns text[]
language sql immutable as $$
  select array['perus', 'ikkunat', 'lattiat', 'keittio', 'desinfiointi', 'kosteat_tilat']
$$;

create or replace function public.allowed_tasks() returns text[]
language sql immutable as $$
  select array['perussiivous', 'ikkunanpesu', 'lattianhoito', 'keittiosiivous', 'tehodesinfiointi',
    'kylpyhuone_sauna', 'uuni_jaakaappi', 'kaappien_sisapinnat']
$$;

create function public.allowed_services() returns text[]
language sql immutable as $$
  select array['kotisiivous', 'kertasiivous', 'muuttosiivous', 'ikkunanpesu', 'toimitilasiivous']
$$;

create function public.allowed_recurrences() returns text[]
language sql immutable as $$
  select array['weekly', 'biweekly', 'every_4_weeks']
$$;

-- The tasks a site of this kind can order, in the order the customer form shows them.
create function public.tasks_for_site_kind(p_kind text) returns text[]
language sql immutable as $$
  select case p_kind
    when 'koti' then array['perussiivous', 'kylpyhuone_sauna', 'uuni_jaakaappi', 'ikkunanpesu',
      'kaappien_sisapinnat']
    when 'toimitila' then array['perussiivous', 'ikkunanpesu', 'lattianhoito', 'keittiosiivous',
      'tehodesinfiointi']
    else '{}'::text[]
  end
$$;

-- ---------------------------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------------------------

-- A home or a business site. The site type is a free description shown next to the name
-- ("Hoivakoti"); it never sets requirements, which stay in required_qualifications.
alter table public.sites
  add column kind text not null default 'toimitila' check (kind in ('koti', 'toimitila')),
  add column site_type text check (site_type is null or btrim(site_type) <> '');

-- A recurring home visit with its regular cleaner. Customers have no select policy: the row
-- names the cleaner, and customers never see cleaner data. They get the schedule of their own
-- bookings through my_booking_recurrences() instead.
create table public.regular_visits (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  worker_id uuid not null references public.workers (id) on delete cascade,
  recurrence text not null check (recurrence = any (public.allowed_recurrences())),
  iso_weekday integer not null check (iso_weekday between 1 and 7),
  start_local time not null,
  duration_minutes integer not null check (duration_minutes between 30 and 12 * 60),
  tasks text[] not null check (cardinality(tasks) > 0 and tasks <@ public.allowed_tasks()),
  -- The first visit; later ones are 7, 14 or 28 days apart from it.
  starts_on date not null,
  check (extract(isodow from starts_on) = iso_weekday)
);
create index regular_visits_site_id_idx on public.regular_visits (site_id);
create index regular_visits_worker_id_idx on public.regular_visits (worker_id);

alter table public.bookings
  add column service text not null default 'toimitilasiivous'
    check (service = any (public.allowed_services())),
  add column regular_visit_id uuid references public.regular_visits (id) on delete set null;
create index bookings_regular_visit_id_idx on public.bookings (regular_visit_id);

grant select on public.regular_visits to authenticated;
alter table public.regular_visits enable row level security;
create policy regular_visits_select on public.regular_visits for select to authenticated
  using ((select public.is_supervisor()));

-- The schedule of the caller's own regular bookings, without the cleaner.
create function public.my_booking_recurrences()
returns table (booking_id uuid, recurrence text, iso_weekday integer, start_local time)
language sql stable security definer
set search_path = ''
as $$
  select b.id, v.recurrence, v.iso_weekday, v.start_local
  from public.bookings b
  join public.sites s on s.id = b.site_id
  join public.regular_visits v on v.id = b.regular_visit_id
  where s.customer_id = (select public.my_customer_id())
$$;

revoke execute on function public.my_booking_recurrences() from public, anon;
grant execute on function public.my_booking_recurrences() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Change requests: tasks must fit the site's kind
-- ---------------------------------------------------------------------------------------------

create or replace function public.change_requests_before_insert() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_customer_id uuid;
  v_booking_start timestamptz;
  v_site_kind text;
begin
  select s.customer_id, lower(b.during), s.kind
    into v_customer_id, v_booking_start, v_site_kind
  from public.bookings b
  join public.sites s on s.id = b.site_id
  where b.id = new.booking_id;

  if not found then
    new.customer_id := null;
    return new;
  end if;

  new.customer_id := v_customer_id;

  -- Plan 011: requested tasks must belong to the site's kind (no business tasks at a home).
  -- Only checked for the booking's own customer: anyone else is rejected by RLS right after this
  -- with the usual 42501, so the error cannot tell them anything about the booking.
  if new.requested_tasks is not null
    and v_customer_id = public.my_customer_id()
    and not (new.requested_tasks <@ public.tasks_for_site_kind(v_site_kind))
  then
    raise exception 'requested tasks do not belong to this site''s services'
      using errcode = '23514';
  end if;

  -- API roles cannot set this column (no column grant), so a value here comes from the seed,
  -- which computes it against its own reference time.
  if new.urgency_at_creation is null then
    new.urgency_at_creation := case
      when least(v_booking_start, coalesce(new.requested_start, v_booking_start)) - now()
        < interval '24 hours'
        then 'short_notice'
      else 'advance'
    end;
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Regular visits: booking generator and seed helpers
-- ---------------------------------------------------------------------------------------------

-- Creates the bookings (service kotisiivous) and the regular cleaner's active shifts of every
-- regular visit for the dates p_from to p_to: starts_on plus a multiple of 7, 14 or 28 days.
-- Times are Helsinki wall clock (demo_local), so a visit stays at 9.00 across a DST change.
create function public.generate_regular_bookings(p_from date, p_to date) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_visit public.regular_visits;
  v_day date;
  v_start timestamptz;
  v_end timestamptz;
  v_booking_id uuid;
begin
  for v_visit in select * from public.regular_visits order by starts_on, id loop
    for v_day in
      select d::date
      from generate_series(
        v_visit.starts_on::timestamp,
        p_to::timestamp,
        make_interval(days => case v_visit.recurrence
          when 'weekly' then 7 when 'biweekly' then 14 else 28 end)
      ) as d
      where d::date >= p_from
    loop
      v_start := public.demo_local(v_day, v_visit.start_local);
      v_end := v_start + make_interval(mins => v_visit.duration_minutes);

      insert into public.bookings (site_id, during, tasks, service, regular_visit_id)
      values (v_visit.site_id, tstzrange(v_start, v_end), v_visit.tasks, 'kotisiivous',
        v_visit.id)
      returning id into v_booking_id;

      insert into public.shifts (worker_id, booking_id, during)
      values (v_visit.worker_id, v_booking_id, tstzrange(v_start, v_end));
    end loop;
  end loop;
end;
$$;

-- The first date on or after p_from that falls on the ISO weekday p_isodow.
create function public.demo_first_weekday(p_from date, p_isodow integer) returns date
language sql immutable
set search_path = ''
as $$
  select p_from + ((p_isodow - extract(isodow from p_from)::integer + 7) % 7)
$$;

-- A one-off home booking with its service and one active shift.
create function public.demo_add_home_booking(
  p_site_id uuid, p_worker_id uuid, p_service text, p_start timestamptz, p_end timestamptz,
  p_tasks text[]
) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_booking_id uuid := public.demo_add_booking(p_site_id, p_worker_id, p_start, p_end, p_tasks);
begin
  update public.bookings set service = p_service where id = v_booking_id;
  return v_booking_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Demo users: a fourth account, "Kotiasiakas", for the household Liisa Virtanen
-- ---------------------------------------------------------------------------------------------

create or replace function public.ensure_demo_users() returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_user record;
begin
  for v_user in
    select * from (values
      ('a0000000-0000-4000-8000-000000000001'::uuid, 'tyonjohtaja@siivousdemo.test',
        'demo-tyonjohtaja',
        '{"provider": "email", "providers": ["email"], "role": "supervisor"}'::jsonb),
      ('a0000000-0000-4000-8000-000000000002'::uuid, 'asiakas1@siivousdemo.test',
        'demo-asiakas1',
        '{"provider": "email", "providers": ["email"], "role": "customer",
          "customer_id": "c0000000-0000-4000-8000-000000000001"}'::jsonb),
      ('a0000000-0000-4000-8000-000000000003'::uuid, 'asiakas2@siivousdemo.test',
        'demo-asiakas2',
        '{"provider": "email", "providers": ["email"], "role": "customer",
          "customer_id": "c0000000-0000-4000-8000-000000000002"}'::jsonb),
      ('a0000000-0000-4000-8000-000000000004'::uuid, 'asiakas3@siivousdemo.test',
        'demo-asiakas3',
        '{"provider": "email", "providers": ["email"], "role": "customer",
          "customer_id": "c0000000-0000-4000-8000-000000000003"}'::jsonb)
    ) as u (id, email, password, app_metadata)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change,
      email_change_token_current, phone_change, phone_change_token, reauthentication_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_user.id, 'authenticated', 'authenticated',
      v_user.email, extensions.crypt(v_user.password, extensions.gen_salt('bf')), now(),
      v_user.app_metadata, '{}'::jsonb, now(), now(),
      '', '', '', '', '', '', '', ''
    )
    on conflict (id) do update set
      email = excluded.email,
      encrypted_password = excluded.encrypted_password,
      email_confirmed_at = coalesce(auth.users.email_confirmed_at, now()),
      raw_app_meta_data = excluded.raw_app_meta_data,
      banned_until = null,
      updated_at = now();

    insert into auth.identities (
      provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) values (
      v_user.id::text, v_user.id,
      jsonb_build_object('sub', v_user.id::text, 'email', v_user.email, 'email_verified', true),
      'email', now(), now(), now()
    )
    on conflict (provider_id, provider) do update set
      identity_data = excluded.identity_data,
      updated_at = now();
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- seed_demo: the existing data plus households, home cleaners and regular visits
-- ---------------------------------------------------------------------------------------------

-- Same as in 20261202000005 except the parts marked "plan 011". The scenario sites, cleaners,
-- shifts and requests are unchanged.
create or replace function public.seed_demo(p_now timestamptz) returns void
language plpgsql
set search_path = ''
as $$
declare
  -- Customers
  c1 constant uuid := 'c0000000-0000-4000-8000-000000000001';
  c2 constant uuid := 'c0000000-0000-4000-8000-000000000002';
  -- Households (plan 011); c3 is the "Kotiasiakas" demo user's customer.
  c3 constant uuid := 'c0000000-0000-4000-8000-000000000003';
  c4 constant uuid := 'c0000000-0000-4000-8000-000000000004';
  c5 constant uuid := 'c0000000-0000-4000-8000-000000000005';
  c6 constant uuid := 'c0000000-0000-4000-8000-000000000006';
  c7 constant uuid := 'c0000000-0000-4000-8000-000000000007';
  c8 constant uuid := 'c0000000-0000-4000-8000-000000000008';
  c9 constant uuid := 'c0000000-0000-4000-8000-000000000009';
  c10 constant uuid := 'c0000000-0000-4000-8000-000000000010';
  -- Sites
  s_kitchen constant uuid := 'b0000000-0000-4000-8000-000000000001';
  s_office constant uuid := 'b0000000-0000-4000-8000-000000000002';
  s_espoo constant uuid := 'b0000000-0000-4000-8000-000000000003';
  s_care constant uuid := 'b0000000-0000-4000-8000-000000000004';
  s_warehouse constant uuid := 'b0000000-0000-4000-8000-000000000005';
  s_agency constant uuid := 'b0000000-0000-4000-8000-000000000006';
  s_kitchen2 constant uuid := 'b0000000-0000-4000-8000-000000000007';
  -- Homes, one per household
  h3 constant uuid := 'b0000000-0000-4000-8000-000000000008';
  h4 constant uuid := 'b0000000-0000-4000-8000-000000000009';
  h5 constant uuid := 'b0000000-0000-4000-8000-000000000010';
  h6 constant uuid := 'b0000000-0000-4000-8000-000000000011';
  h7 constant uuid := 'b0000000-0000-4000-8000-000000000012';
  h8 constant uuid := 'b0000000-0000-4000-8000-000000000013';
  h9 constant uuid := 'b0000000-0000-4000-8000-000000000014';
  h10 constant uuid := 'b0000000-0000-4000-8000-000000000015';
  -- Workers
  w_aino constant uuid := 'e0000000-0000-4000-8000-000000000001';
  w_mikko constant uuid := 'e0000000-0000-4000-8000-000000000002';
  w_sanna constant uuid := 'e0000000-0000-4000-8000-000000000003';
  w_timo constant uuid := 'e0000000-0000-4000-8000-000000000004';
  w_laura constant uuid := 'e0000000-0000-4000-8000-000000000005';
  w_elina constant uuid := 'e0000000-0000-4000-8000-000000000006';
  w_hanna constant uuid := 'e0000000-0000-4000-8000-000000000007';
  w_pekka constant uuid := 'e0000000-0000-4000-8000-000000000008';
  w_jussi constant uuid := 'e0000000-0000-4000-8000-000000000009';
  w_oona constant uuid := 'e0000000-0000-4000-8000-000000000010';
  -- Home cleaners (plan 011)
  w_maija constant uuid := 'e0000000-0000-4000-8000-000000000011';
  w_ville constant uuid := 'e0000000-0000-4000-8000-000000000012';
  w_leena constant uuid := 'e0000000-0000-4000-8000-000000000013';
  -- Demo users (created by ensure_demo_users)
  u_customer1 constant uuid := 'a0000000-0000-4000-8000-000000000002';
  u_customer2 constant uuid := 'a0000000-0000-4000-8000-000000000003';

  v_day date := (p_now at time zone 'Europe/Helsinki')::date;
  v_t timestamptz := to_timestamp(ceil(extract(epoch from p_now) / 1800) * 1800);
  v_s2_start timestamptz := public.demo_working_start(v_t + interval '4 hours');
  v_s3_start timestamptz := public.demo_working_start(v_t + interval '5 hours');
  v_s3_day date := (v_s3_start at time zone 'Europe/Helsinki')::date;
  v_booking_id uuid;
  v_fill_day date;
begin
  truncate public.audit_log, public.change_requests, public.shifts, public.bookings,
    public.regular_visits,
    public.absences, public.reserve_slots, public.worker_availability, public.workers,
    public.sites, public.customers
    restart identity;

  insert into public.customers (id, name) values
    (c1, 'Ravintolaketju Esimerkki Oy'),
    (c2, 'Kiinteistöpalvelu Esimerkki Oy'),
    (c3, 'Liisa Virtanen'),
    (c4, 'Matti Laaksonen'),
    (c5, 'Anna Heikkinen'),
    (c6, 'Juha Lehtonen'),
    (c7, 'Sari Hämäläinen'),
    (c8, 'Kari Salminen'),
    (c9, 'Tiina Järvinen'),
    (c10, 'Mikael Lindqvist');

  insert into public.sites (id, customer_id, name, address, area, required_qualifications) values
    (s_kitchen, c1, 'Ravintola Esimerkki, keittiö', 'Esimerkkikatu 1, Helsinki', 'Keskusta',
      array['hygieniapassi']),
    (s_office, c1, 'Esimerkki Oy:n toimisto', 'Demotie 5, Helsinki', 'Pasila', '{}'),
    (s_kitchen2, c1, 'Ravintola Esimerkki Itä, keittiö', 'Kuvitteellinen kuja 3, Helsinki',
      'Itäkeskus', array['hygieniapassi']),
    (s_espoo, c2, 'Toimitalo Länsi', 'Testitie 10, Espoo', 'Espoo', '{}'),
    (s_care, c2, 'Palvelutalo Esimerkki', 'Hoivapolku 2, Helsinki', 'Itäkeskus',
      array['rokotussuoja_48']),
    (s_warehouse, c2, 'Logistiikkavarasto Esimerkki', 'Varastokatu 8, Helsinki', 'Pasila',
      array['tyoturvallisuuskortti']),
    (s_agency, c2, 'Esimerkkivirasto', 'Virastokatu 4, Helsinki', 'Keskusta',
      array['turvallisuusselvitys']);

  -- Site type: a description only (plan 011). It never sets requirements; those stay on the site.
  update public.sites s set site_type = t.site_type
  from (values
    (s_kitchen, 'Ravintolakeittiö'), (s_kitchen2, 'Ravintolakeittiö'),
    (s_office, 'Toimisto'), (s_espoo, 'Toimisto'),
    (s_care, 'Hoivakoti'), (s_warehouse, 'Varasto'), (s_agency, 'Virasto')
  ) as t (id, site_type)
  where s.id = t.id;

  -- Homes (plan 011). Areas reuse the four existing ones, so travel buffers work as before.
  insert into public.sites (id, customer_id, name, address, area, kind) values
    (h3, c3, 'Koti, Esimerkkitie 12', 'Esimerkkitie 12 A 4, Helsinki', 'Keskusta', 'koti'),
    (h4, c4, 'Koti, Demopolku 7', 'Demopolku 7 B 12, Helsinki', 'Pasila', 'koti'),
    (h5, c5, 'Koti, Kuvitelmankatu 3', 'Kuvitelmankatu 3 C 21, Helsinki', 'Keskusta', 'koti'),
    (h6, c6, 'Koti, Testikuja 5', 'Testikuja 5, Espoo', 'Espoo', 'koti'),
    (h7, c7, 'Koti, Malliranta 9', 'Malliranta 9 A 2, Espoo', 'Espoo', 'koti'),
    (h8, c8, 'Koti, Esimerkkipolku 14', 'Esimerkkipolku 14, Helsinki', 'Itäkeskus', 'koti'),
    (h9, c9, 'Koti, Demotie 21', 'Demotie 21 D 8, Helsinki', 'Itäkeskus', 'koti'),
    (h10, c10, 'Koti, Kuvakatu 2', 'Kuvakatu 2 B 6, Helsinki', 'Pasila', 'koti');

  insert into public.workers (id, name, skills, qualifications, contract_minutes_per_week) values
    (w_aino, 'Aino Laine', array['perus', 'keittio'], array['hygieniapassi'], 1800),
    (w_mikko, 'Mikko Virta', array['perus', 'keittio'], array['hygieniapassi'], 2250),
    (w_sanna, 'Sanna Koski', array['perus', 'keittio'], '{}', 2250),
    (w_timo, 'Timo Niemi', array['perus', 'ikkunat'], array['tyoturvallisuuskortti'], 2250),
    (w_laura, 'Laura Salo', array['perus', 'ikkunat', 'lattiat'], '{}', 1200),
    (w_elina, 'Elina Harju', array['perus', 'ikkunat', 'desinfiointi'],
      array['rokotussuoja_48'], 2250),
    (w_hanna, 'Hanna Lehto', array['perus', 'lattiat'], array['rokotussuoja_48'], 1800),
    (w_pekka, 'Pekka Mäki', array['perus', 'keittio', 'desinfiointi'],
      array['hygieniapassi', 'rokotussuoja_48'], 1200),
    (w_jussi, 'Jussi Aalto', array['perus', 'keittio'],
      array['hygieniapassi', 'turvallisuusselvitys'], 1800),
    (w_oona, 'Oona Rinne', array['perus', 'ikkunat'], '{}', 0),
    -- Home cleaners: no qualifications, so they never fit the scenario sites 1 and 4.
    (w_maija, 'Maija Korhonen', array['perus', 'kosteat_tilat', 'keittio'], '{}', 1800),
    (w_ville, 'Ville Nieminen', array['perus', 'ikkunat', 'kosteat_tilat'], '{}', 1500),
    (w_leena, 'Leena Mäkinen', array['perus', 'keittio', 'ikkunat'], '{}', 1200);

  -- Weekly availability (Helsinki local time). Laura is weekdays only: her scenario 3 slot is
  -- covered by her reserve slot, which also counts as eligible time.
  insert into public.worker_availability (worker_id, iso_weekday, start_local, end_local)
  select w.id, wd, w.start_local, w.end_local
  from (values
    (w_aino, time '07:00', time '19:00', 7),
    (w_mikko, time '07:00', time '17:00', 7),
    (w_sanna, time '07:00', time '21:00', 7),
    (w_timo, time '07:00', time '23:00', 7),
    (w_laura, time '08:00', time '16:00', 5),
    (w_elina, time '07:00', time '22:00', 7),
    (w_hanna, time '07:00', time '15:00', 5),
    (w_pekka, time '07:00', time '19:00', 7),
    (w_jussi, time '08:00', time '18:00', 7),
    (w_oona, time '07:00', time '21:00', 7),
    (w_maija, time '08:00', time '16:00', 5),
    (w_ville, time '08:00', time '18:00', 6),
    (w_leena, time '08:00', time '18:00', 7)
  ) as w (id, start_local, end_local, days)
  cross join generate_series(1, 7) as wd
  where wd <= w.days;

  -- Past shifts: site familiarity for the explanations ("kohde tuttu").
  perform public.demo_add_booking(s_kitchen, w_aino,
    public.demo_local(v_day - 14, '09:00'), public.demo_local(v_day - 14, '12:00'),
    array['keittiosiivous', 'perussiivous']);
  perform public.demo_add_booking(s_kitchen, w_aino,
    public.demo_local(v_day - 7, '09:00'), public.demo_local(v_day - 7, '12:00'),
    array['keittiosiivous', 'perussiivous']);
  perform public.demo_add_booking(s_office, w_sanna,
    public.demo_local(v_day - 7, '08:00'), public.demo_local(v_day - 7, '10:00'),
    array['perussiivous']);
  perform public.demo_add_booking(s_care, w_hanna,
    public.demo_local(v_day - 7, '10:00'), public.demo_local(v_day - 7, '13:00'),
    array['perussiivous']);

  -- Future bookings without a request, so customers have something to request changes on.
  perform public.demo_add_booking(s_office, w_sanna,
    public.demo_local(v_day + 5, '09:00'), public.demo_local(v_day + 5, '11:00'),
    array['perussiivous', 'ikkunanpesu']);
  perform public.demo_add_booking(s_kitchen, w_aino,
    public.demo_local(v_day + 6, '14:00'), public.demo_local(v_day + 6, '17:00'),
    array['keittiosiivous']);

  -- Zero-hour cleaner: available every day but on a 0 h contract, so outside a reserve slot she
  -- needs a supervisor override with a reason. One reserve slot on D+5, away from the scenarios.
  insert into public.reserve_slots (worker_id, during)
  values (w_oona, tstzrange(public.demo_local(v_day + 5, '08:00'), public.demo_local(v_day + 5, '16:00')));

  -- Scenario 1: advance move with a clear best candidate.
  -- Booking D+3 09:00 to 12:00, moved to D+4 13:00 to 16:00. Mikko (assigned) is busy at the new
  -- time, Sanna lacks hygieniapassi, Pekka is on leave, Jussi qualifies but has more hours this
  -- week and no history at the site, Aino qualifies, knows the site and has few hours.
  v_booking_id := public.demo_add_booking(s_kitchen, w_mikko,
    public.demo_local(v_day + 3, '09:00'), public.demo_local(v_day + 3, '12:00'),
    array['keittiosiivous', 'perussiivous']);
  insert into public.change_requests (booking_id, customer_id, kind, requested_start,
    customer_note, urgency_at_creation, created_by, created_at)
  values (v_booking_id, c1, 'move', public.demo_local(v_day + 4, '13:00'),
    'Keittiössä on huoltotöitä aamupäivällä, siirtäisimme siivouksen seuraavaan iltapäivään.',
    'advance', u_customer1, p_now - interval '2 hours');

  perform public.demo_add_booking(s_kitchen2, w_mikko,
    public.demo_local(v_day + 4, '12:00'), public.demo_local(v_day + 4, '14:00'),
    array['keittiosiivous']);
  insert into public.absences (worker_id, during, reason)
  values (w_pekka, tstzrange(public.demo_local(v_day + 4, '00:00'),
    public.demo_local(v_day + 5, '00:00')), 'loma');
  for v_fill_day in select * from public.demo_week_days(v_day + 4, array[v_day + 4], 2) loop
    perform public.demo_add_booking(s_agency, w_jussi,
      public.demo_local(v_fill_day, '08:00'), public.demo_local(v_fill_day, '14:00'),
      array['perussiivous']);
  end loop;

  -- Scenario 2: short-notice extension from 2 h to 3 h; Sanna is free afterwards.
  v_booking_id := public.demo_add_booking(s_office, w_sanna,
    v_s2_start, v_s2_start + interval '2 hours', array['perussiivous']);
  insert into public.change_requests (booking_id, customer_id, kind, requested_duration_minutes,
    customer_note, urgency_at_creation, created_by, created_at)
  values (v_booking_id, c1, 'scope', 180,
    'Neuvotteluhuoneet tarvitsevat tänään lisäsiivouksen, pidennys tunnilla.',
    'short_notice', u_customer1, p_now - interval '30 minutes');

  -- Scenario 3: short-notice extension from 2 h to 3 h. Timo's next shift is in another area
  -- 75 minutes after the original end: fine today, but after the extension only 15 minutes are
  -- left, under the 30 minute travel buffer. Laura has a reserve slot and is already above her
  -- contract hours this week (22 h of 20 h), which is allowed with no penalty.
  v_booking_id := public.demo_add_booking(s_espoo, w_timo,
    v_s3_start, v_s3_start + interval '2 hours', array['perussiivous', 'ikkunanpesu']);
  insert into public.change_requests (booking_id, customer_id, kind, requested_duration_minutes,
    customer_note, urgency_at_creation, created_by, created_at)
  values (v_booking_id, c2, 'scope', 180,
    'Aulan lasiseinät on saatava pestyä ennen huomista tilaisuutta, tarvitsemme tunnin lisää.',
    'short_notice', u_customer2, p_now - interval '15 minutes');

  perform public.demo_add_booking(s_warehouse, w_timo,
    v_s3_start + interval '3 hours 15 minutes', v_s3_start + interval '5 hours 15 minutes',
    array['perussiivous', 'lattianhoito']);
  insert into public.reserve_slots (worker_id, during)
  values (w_laura, tstzrange(v_s3_start - interval '1 hour', v_s3_start + interval '5 hours'));
  for v_fill_day in select * from public.demo_week_days(v_s3_day, array[v_s3_day], 4) loop
    perform public.demo_add_booking(s_espoo, w_laura,
      public.demo_local(v_fill_day, '08:00'), public.demo_local(v_fill_day, '13:30'),
      array['perussiivous', 'ikkunanpesu']);
  end loop;

  -- Scenario 4: nobody fits. The request adds tehodesinfiointi at a care home (rokotussuoja
  -- required). Only Elina and Pekka have both the skill and the qualification: Elina has an
  -- overlapping shift, Pekka would exceed his contract hours (19 h + 3 h of 20 h) with no
  -- reserve slot. Elina is free on other days, so alternative slots exist.
  v_booking_id := public.demo_add_booking(s_care, w_hanna,
    public.demo_local(v_day + 2, '10:00'), public.demo_local(v_day + 2, '13:00'),
    array['perussiivous']);
  insert into public.change_requests (booking_id, customer_id, kind, requested_tasks,
    customer_note, urgency_at_creation, created_by, created_at)
  values (v_booking_id, c2, 'scope', array['perussiivous', 'tehodesinfiointi'],
    'Osastolla on todettu vatsatautia, tarvitsemme tehostetun desinfioinnin.',
    'advance', u_customer2, p_now - interval '1 hour');

  perform public.demo_add_booking(s_office, w_elina,
    public.demo_local(v_day + 2, '11:00'), public.demo_local(v_day + 2, '15:00'),
    array['perussiivous', 'ikkunanpesu']);
  for v_fill_day in
    select * from public.demo_week_days(v_day + 2, array[v_day + 2, v_day + 4], 3)
  loop
    perform public.demo_add_booking(s_kitchen2, w_pekka,
      public.demo_local(v_fill_day, '08:00'), public.demo_local(v_fill_day, '14:20'),
      array['keittiosiivous']);
  end loop;

  -- Regular home visits (plan 011). starts_on is the visit's weekday in the week 4 weeks back,
  -- so the bookings run from 4 weeks back to 6 weeks ahead. Each cleaner's visits are on
  -- different weekdays (or, for Hanna and Elina, at hours away from their scenario shifts), so
  -- no generated shift can overlap another.
  insert into public.regular_visits (site_id, worker_id, recurrence, iso_weekday, start_local,
    duration_minutes, tasks, starts_on)
  select v.site_id, v.worker_id, v.recurrence, v.iso_weekday, v.start_local, v.duration_minutes,
    v.tasks, public.demo_first_weekday(v_day - 28, v.iso_weekday)
  from (values
    (h3, w_maija, 'weekly', 2, time '09:00', 180, array['perussiivous', 'kylpyhuone_sauna']),
    (h4, w_maija, 'biweekly', 4, time '09:00', 180, array['perussiivous', 'uuni_jaakaappi']),
    (h5, w_maija, 'every_4_weeks', 1, time '12:30', 180,
      array['perussiivous', 'kaappien_sisapinnat']),
    (h6, w_ville, 'weekly', 3, time '10:00', 120, array['perussiivous']),
    (h7, w_ville, 'biweekly', 5, time '13:00', 180, array['perussiivous', 'ikkunanpesu']),
    (h8, w_ville, 'every_4_weeks', 6, time '10:00', 240,
      array['perussiivous', 'kylpyhuone_sauna', 'ikkunanpesu']),
    -- Existing cleaners: Hanna before her 10:00 scenario shifts, Elina after her 11 to 15 shift.
    (h9, w_hanna, 'weekly', 5, time '07:00', 120, array['perussiivous']),
    (h10, w_elina, 'weekly', 4, time '17:30', 120, array['perussiivous'])
  ) as v (site_id, worker_id, recurrence, iso_weekday, start_local, duration_minutes, tasks);

  perform public.generate_regular_bookings(v_day - 28, v_day + 42);

  -- One-off home bookings in the coming weeks (Leena, who has no regular visits).
  perform public.demo_add_home_booking(h5, w_leena, 'kertasiivous',
    public.demo_local(v_day + 8, '10:00'), public.demo_local(v_day + 8, '14:00'),
    array['perussiivous', 'kaappien_sisapinnat', 'uuni_jaakaappi']);
  perform public.demo_add_home_booking(h6, w_leena, 'muuttosiivous',
    public.demo_local(v_day + 10, '09:00'), public.demo_local(v_day + 10, '14:00'),
    array['perussiivous', 'uuni_jaakaappi', 'kaappien_sisapinnat', 'ikkunanpesu']);
  perform public.demo_add_home_booking(h4, w_leena, 'ikkunanpesu',
    public.demo_local(v_day + 12, '13:00'), public.demo_local(v_day + 12, '16:00'),
    array['ikkunanpesu']);
end;
$$;

revoke execute on function
  public.generate_regular_bookings(date, date),
  public.demo_first_weekday(date, integer),
  public.demo_add_home_booking(uuid, uuid, text, timestamptz, timestamptz, text[])
from public, anon, authenticated;
