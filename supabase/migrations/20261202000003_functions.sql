-- Plan 002: triggers and RPCs.
-- Every function that writes runs as security definer with an empty search_path (all names are
-- schema-qualified), and checks the caller's role itself.

-- ---------------------------------------------------------------------------------------------
-- Change request triggers
-- ---------------------------------------------------------------------------------------------

-- Fills in what the client must not choose: the owning customer (from the booking) and the
-- urgency at creation. Security definer so a request on someone else's booking still gets that
-- booking's customer and is then rejected by the RLS insert check (which runs after this).
-- An unknown booking leaves customer_id null, so RLS rejects it with the same 42501 as someone
-- else's booking and a caller cannot probe which booking ids exist.
create function public.change_requests_before_insert() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_customer_id uuid;
  v_booking_start timestamptz;
begin
  select s.customer_id, lower(b.during)
    into v_customer_id, v_booking_start
  from public.bookings b
  join public.sites s on s.id = b.site_id
  where b.id = new.booking_id;

  if not found then
    new.customer_id := null;
    return new;
  end if;

  new.customer_id := v_customer_id;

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

create trigger change_requests_before_insert
  before insert on public.change_requests
  for each row execute function public.change_requests_before_insert();

create function public.change_requests_after_insert() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (actor_id, action, request_id, details)
  values (new.created_by, 'request_created', new.id,
    jsonb_build_object('kind', new.kind, 'urgency_at_creation', new.urgency_at_creation));
  return new;
end;
$$;

create trigger change_requests_after_insert
  after insert on public.change_requests
  for each row execute function public.change_requests_after_insert();

-- ---------------------------------------------------------------------------------------------
-- assign_shift: the only way a request becomes an assignment
-- ---------------------------------------------------------------------------------------------

-- Assigns a worker to the booking as the request asks, in one transaction. The hard-constraint
-- check and ranking happen in TypeScript (plan 003); here the database guarantees consistency
-- and that no worker is double booked. A non-blank override reason marks a supervisor override
-- of a near-match. It goes only to the audit log, because decision_reason is visible to the
-- customer.
--
-- Returns {"ok": true, "shift_id": ...} or {"ok": false, "error": <code>} where code is
-- conflict | request_not_found | request_not_open | worker_not_found | booking_not_open.
create function public.assign_shift(
  p_request_id uuid,
  p_worker_id uuid,
  p_override_reason text default null
) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_request public.change_requests;
  v_booking public.bookings;
  v_reason text := nullif(btrim(coalesce(p_override_reason, '')), '');
  v_start timestamptz;
  v_minutes integer;
  v_range tstzrange;
  v_shift_id uuid;
begin
  if not public.is_supervisor() then
    raise exception 'only a supervisor can assign shifts' using errcode = '42501';
  end if;

  -- Lock the request so two supervisors cannot approve it at the same time.
  select * into v_request from public.change_requests where id = p_request_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'request_not_found');
  end if;
  if v_request.status not in ('new', 'awaiting_customer') then
    return jsonb_build_object('ok', false, 'error', 'request_not_open');
  end if;
  if not exists (select 1 from public.workers where id = p_worker_id) then
    return jsonb_build_object('ok', false, 'error', 'worker_not_found');
  end if;

  select * into v_booking from public.bookings where id = v_request.booking_id for update;
  -- Work cannot be moved on a cancelled booking or one that has already started.
  if v_booking.status <> 'scheduled' or lower(v_booking.during) <= now() then
    return jsonb_build_object('ok', false, 'error', 'booking_not_open');
  end if;

  v_start := coalesce(v_request.requested_start, lower(v_booking.during));
  v_minutes := coalesce(
    v_request.requested_duration_minutes,
    (extract(epoch from upper(v_booking.during) - lower(v_booking.during)) / 60)::integer
  );
  v_range := tstzrange(v_start, v_start + make_interval(mins => v_minutes));

  -- Inner block = savepoint: on a double booking only these two statements roll back.
  begin
    update public.shifts set status = 'cancelled'
    where booking_id = v_booking.id and status = 'active';

    insert into public.shifts (worker_id, booking_id, during)
    values (p_worker_id, v_booking.id, v_range)
    returning id into v_shift_id;
  exception when exclusion_violation then
    insert into public.audit_log (action, request_id, details)
    values ('assign_conflict', p_request_id,
      jsonb_build_object('worker_id', p_worker_id, 'during', v_range::text));
    return jsonb_build_object('ok', false, 'error', 'conflict');
  end;

  update public.bookings
  set during = v_range, tasks = coalesce(v_request.requested_tasks, v_booking.tasks)
  where id = v_booking.id;

  update public.change_requests
  set status = 'approved', decided_at = now()
  where id = p_request_id;

  insert into public.audit_log (action, request_id, details)
  values (
    case when v_reason is null then 'assigned' else 'override_assigned' end,
    p_request_id,
    jsonb_strip_nulls(jsonb_build_object(
      'worker_id', p_worker_id,
      'shift_id', v_shift_id,
      'during', v_range::text,
      'override_reason', v_reason
    ))
  );

  return jsonb_build_object('ok', true, 'shift_id', v_shift_id);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Demo users
-- ---------------------------------------------------------------------------------------------

-- Creates or restores the three demo users. Running it again resets passwords and roles, so one
-- evaluator changing a password cannot lock the others out. The passwords are public on purpose:
-- the login page shows them (plan 004). Writing to auth.users directly is the usual Supabase seed
-- pattern; the token columns must be '' rather than null or Auth fails to load the user.
create function public.ensure_demo_users() returns void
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
          "customer_id": "c0000000-0000-4000-8000-000000000002"}'::jsonb)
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
-- Demo seed helpers
-- ---------------------------------------------------------------------------------------------

-- A Helsinki wall-clock time on a given date, as a timestamptz (handles DST).
create function public.demo_local(p_day date, p_time time) returns timestamptz
language sql stable
set search_path = ''
as $$
  select (p_day + p_time) at time zone 'Europe/Helsinki'
$$;

-- The first working-hours start at or after p_at: p_at itself if it falls between 07:00 and
-- 17:00 Helsinki time, otherwise 08:00 the same morning (before 07:00) or the next morning.
-- Short-notice scenarios use this, so they never land in the middle of the night.
create function public.demo_working_start(p_at timestamptz) returns timestamptz
language plpgsql stable
set search_path = ''
as $$
declare
  v_local timestamp := p_at at time zone 'Europe/Helsinki';
begin
  if v_local::time between time '07:00' and time '17:00' then
    return p_at;
  elsif v_local::time < time '07:00' then
    return public.demo_local(v_local::date, time '08:00');
  else
    return public.demo_local(v_local::date + 1, time '08:00');
  end if;
end;
$$;

-- The first p_count days of the ISO week (Monday to Sunday) containing p_day, skipping p_skip.
create function public.demo_week_days(p_day date, p_skip date[], p_count integer)
returns setof date
language sql stable
set search_path = ''
as $$
  select d::date
  from generate_series(
    (p_day - (extract(isodow from p_day)::integer - 1))::timestamp,
    (p_day - (extract(isodow from p_day)::integer - 1) + 6)::timestamp,
    interval '1 day'
  ) as d
  where not (d::date = any (p_skip))
  order by d
  limit p_count
$$;

-- Inserts a booking with one active shift and returns the booking id.
create function public.demo_add_booking(
  p_site_id uuid, p_worker_id uuid, p_start timestamptz, p_end timestamptz, p_tasks text[]
) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_booking_id uuid;
begin
  insert into public.bookings (site_id, during, tasks)
  values (p_site_id, tstzrange(p_start, p_end), p_tasks)
  returning id into v_booking_id;

  insert into public.shifts (worker_id, booking_id, during)
  values (p_worker_id, v_booking_id, tstzrange(p_start, p_end));

  return v_booking_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- seed_demo: all demo data, relative to p_now
-- ---------------------------------------------------------------------------------------------

-- Wipes the domain tables and rebuilds them around p_now. Fixed UUIDs for customers, sites and
-- workers keep the demo users' customer_id valid across resets. All names are fictional.
--
-- D = today's date in Helsinki, T = p_now rounded up to the next 30 minutes.
-- Scenario 1: advance move, one clear best cleaner (kitchen site, hygieniapassi required).
-- Scenario 2: short-notice extension, the current cleaner can absorb it.
-- Scenario 3: short-notice extension, the current cleaner's next shift breaks the travel
--             buffer; a reserve volunteer above contract hours is the best replacement.
-- Scenario 4: nobody meets the hard constraints (only near-matches).
create function public.seed_demo(p_now timestamptz) returns void
language plpgsql
set search_path = ''
as $$
declare
  -- Customers
  c1 constant uuid := 'c0000000-0000-4000-8000-000000000001';
  c2 constant uuid := 'c0000000-0000-4000-8000-000000000002';
  -- Sites
  s_kitchen constant uuid := 'b0000000-0000-4000-8000-000000000001';
  s_office constant uuid := 'b0000000-0000-4000-8000-000000000002';
  s_espoo constant uuid := 'b0000000-0000-4000-8000-000000000003';
  s_care constant uuid := 'b0000000-0000-4000-8000-000000000004';
  s_warehouse constant uuid := 'b0000000-0000-4000-8000-000000000005';
  s_agency constant uuid := 'b0000000-0000-4000-8000-000000000006';
  s_kitchen2 constant uuid := 'b0000000-0000-4000-8000-000000000007';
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
    public.absences, public.reserve_slots, public.worker_availability, public.workers,
    public.sites, public.customers
    restart identity;

  insert into public.customers (id, name) values
    (c1, 'Ravintolaketju Esimerkki Oy'),
    (c2, 'Kiinteistöpalvelu Esimerkki Oy');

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
      array['hygieniapassi', 'turvallisuusselvitys'], 1800);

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
    (w_jussi, time '08:00', time '18:00', 7)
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
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- reset_demo: the supervisor's "Palauta demodata" button
-- ---------------------------------------------------------------------------------------------

create function public.reset_demo() returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.is_supervisor() then
    raise exception 'only a supervisor can reset the demo' using errcode = '42501';
  end if;

  perform public.ensure_demo_users();
  perform public.seed_demo(now());

  insert into public.audit_log (action) values ('demo_reset');
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Execute rights: functions are executable by PUBLIC by default. Only the two RPCs and the RLS
-- helpers are meant for the API; everything else is internal.
-- ---------------------------------------------------------------------------------------------

revoke execute on function
  public.change_requests_before_insert(),
  public.change_requests_after_insert(),
  public.ensure_demo_users(),
  public.demo_local(date, time),
  public.demo_working_start(timestamptz),
  public.demo_week_days(date, date[], integer),
  public.demo_add_booking(uuid, uuid, timestamptz, timestamptz, text[]),
  public.seed_demo(timestamptz)
from public, anon, authenticated;

revoke execute on function public.assign_shift(uuid, uuid, text), public.reset_demo()
from public, anon;
grant execute on function public.assign_shift(uuid, uuid, text), public.reset_demo()
to authenticated;
