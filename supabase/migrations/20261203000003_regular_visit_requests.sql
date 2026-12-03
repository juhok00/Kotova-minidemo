-- Plan 013: proposing times to the customer, the regular cleaner's first name for customers,
-- skipping one regular visit, and changing a regular visit's cleaner from a date.

-- ---------------------------------------------------------------------------------------------
-- Request kind "skip" and new audit actions
-- ---------------------------------------------------------------------------------------------

alter table public.change_requests drop constraint change_requests_kind_check;
alter table public.change_requests
  add constraint change_requests_kind_check check (kind in ('move', 'scope', 'skip'));

alter table public.change_requests drop constraint change_requests_kind_fields;
alter table public.change_requests add constraint change_requests_kind_fields check (
  (kind = 'move' and requested_start is not null)
  or (kind = 'scope' and (requested_duration_minutes is not null or requested_tasks is not null))
  or (kind = 'skip' and requested_start is null and requested_duration_minutes is null
    and requested_tasks is null)
);

alter table public.audit_log drop constraint audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (action in (
  'request_created', 'assigned', 'override_assigned', 'assign_conflict',
  'proposed', 'rejected', 'slot_chosen', 'demo_reset',
  'slots_declined', 'skip_approved', 'regular_visit_reassigned'
));

-- Never written by any code: the offers live in slot_offers, where the cleaner can be kept from
-- the customer.
alter table public.change_requests drop column proposed_slots;

-- ---------------------------------------------------------------------------------------------
-- Slot offers: the times the supervisor proposed, each with the cleaner it was computed for
-- ---------------------------------------------------------------------------------------------

-- Supervisor only. Customers read their offers through my_slot_offers(), which never returns
-- the cleaner (only the regular cleaner's first name, decided with the user).
create table public.slot_offers (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.change_requests (id) on delete cascade,
  during tstzrange not null check (public.is_bounded_range(during)),
  worker_id uuid not null references public.workers (id) on delete cascade,
  is_regular boolean not null default false,
  unique (request_id, during)
);
create index slot_offers_request_id_idx on public.slot_offers (request_id);

grant select on public.slot_offers to authenticated;
alter table public.slot_offers enable row level security;
create policy slot_offers_select on public.slot_offers for select to authenticated
  using ((select public.is_supervisor()));

-- ---------------------------------------------------------------------------------------------
-- Change requests: a skip only for a booking generated from a regular visit
-- ---------------------------------------------------------------------------------------------

-- Same as in 20261203000001 plus the skip check.
create or replace function public.change_requests_before_insert() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_customer_id uuid;
  v_booking_start timestamptz;
  v_site_kind text;
  v_regular_visit_id uuid;
begin
  select s.customer_id, lower(b.during), s.kind, b.regular_visit_id
    into v_customer_id, v_booking_start, v_site_kind, v_regular_visit_id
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

  -- Plan 013: only a visit of a regular agreement can be skipped. Same caller rule as above.
  if new.kind = 'skip'
    and v_regular_visit_id is null
    and v_customer_id = public.my_customer_id()
  then
    raise exception 'only a regular visit can be skipped' using errcode = '23514';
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
-- propose_slots: the supervisor offers 1 to 3 times to the customer
-- ---------------------------------------------------------------------------------------------

-- p_slots is a JSON array of {"start", "end", "worker_id", "is_regular"}. The app has checked
-- every hard constraint for each slot's cleaner; this function checks the request and the shape.
-- Returns {"ok": true} or {"ok": false, "error": <code>} where code is invalid_slots |
-- request_not_found | request_not_open | wrong_kind | booking_not_open.
create function public.propose_slots(p_request_id uuid, p_slots jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_request public.change_requests;
  v_booking public.bookings;
  v_count integer;
begin
  if not public.is_supervisor() then
    raise exception 'only a supervisor can propose times' using errcode = '42501';
  end if;

  if p_slots is null or jsonb_typeof(p_slots) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'invalid_slots');
  end if;
  v_count := jsonb_array_length(p_slots);
  if v_count not between 1 and 3 then
    return jsonb_build_object('ok', false, 'error', 'invalid_slots');
  end if;

  select * into v_request from public.change_requests where id = p_request_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'request_not_found');
  end if;
  if v_request.status <> 'new' then
    return jsonb_build_object('ok', false, 'error', 'request_not_open');
  end if;
  if v_request.kind not in ('move', 'scope') then
    return jsonb_build_object('ok', false, 'error', 'wrong_kind');
  end if;

  select * into v_booking from public.bookings where id = v_request.booking_id for update;
  if v_booking.status <> 'scheduled' or lower(v_booking.during) <= now() then
    return jsonb_build_object('ok', false, 'error', 'booking_not_open');
  end if;

  -- Every slot in the future, end after start, a known cleaner, and no start twice.
  if exists (
    select 1
    from jsonb_to_recordset(p_slots) as s (start timestamptz, "end" timestamptz, worker_id uuid,
      is_regular boolean)
    where s.start is null or s."end" is null or s.start <= now() or s."end" <= s.start
      or s.worker_id is null
      or not exists (select 1 from public.workers w where w.id = s.worker_id)
  ) or (
    select count(distinct s.start)
    from jsonb_to_recordset(p_slots) as s (start timestamptz)
  ) <> v_count then
    return jsonb_build_object('ok', false, 'error', 'invalid_slots');
  end if;

  delete from public.slot_offers where request_id = p_request_id;
  insert into public.slot_offers (request_id, during, worker_id, is_regular)
  select p_request_id, tstzrange(s.start, s."end"), s.worker_id, coalesce(s.is_regular, false)
  from jsonb_to_recordset(p_slots) as s (start timestamptz, "end" timestamptz, worker_id uuid,
    is_regular boolean);

  update public.change_requests set status = 'awaiting_customer' where id = p_request_id;

  insert into public.audit_log (action, request_id, details)
  values ('proposed', p_request_id, jsonb_build_object('slots', (
    select jsonb_agg(jsonb_build_object(
      'during', o.during::text, 'worker_id', o.worker_id, 'is_regular', o.is_regular)
      order by lower(o.during))
    from public.slot_offers o where o.request_id = p_request_id
  )));

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- choose_slot / decline_slots: the customer answers the offer
-- ---------------------------------------------------------------------------------------------

-- The customer picks one offered start. The offer's cleaner is assigned in one transaction, like
-- assign_shift with the slot's range. Overlap and absence are checked again here, because they
-- can change between the offer and the pick; if either fails the request goes back to the
-- supervisor ('new'). Returns {"ok": true} or {"ok": false, "error": <code>} where code is
-- request_not_found | request_not_open | slot_not_offered | requested_time_passed |
-- booking_not_open | slot_taken.
create function public.choose_slot(p_request_id uuid, p_start timestamptz) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_customer_id uuid := public.my_customer_id();
  v_request public.change_requests;
  v_offer public.slot_offers;
  v_booking public.bookings;
  v_shift_id uuid;
  v_taken boolean := false;
begin
  if v_customer_id is null then
    raise exception 'only a customer can choose a time' using errcode = '42501';
  end if;

  -- Someone else's request looks the same as a missing one.
  select * into v_request from public.change_requests
  where id = p_request_id and customer_id = v_customer_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'request_not_found');
  end if;
  if v_request.status <> 'awaiting_customer' then
    return jsonb_build_object('ok', false, 'error', 'request_not_open');
  end if;

  select * into v_offer from public.slot_offers
  where request_id = p_request_id and lower(during) = p_start;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'slot_not_offered');
  end if;
  if lower(v_offer.during) <= now() then
    return jsonb_build_object('ok', false, 'error', 'requested_time_passed');
  end if;

  select * into v_booking from public.bookings where id = v_request.booking_id for update;
  if v_booking.status <> 'scheduled' or lower(v_booking.during) <= now() then
    return jsonb_build_object('ok', false, 'error', 'booking_not_open');
  end if;

  if exists (
    select 1 from public.absences a
    where a.worker_id = v_offer.worker_id and a.during && v_offer.during
  ) then
    v_taken := true;
  else
    -- Inner block = savepoint: on a double booking only these two statements roll back.
    begin
      update public.shifts set status = 'cancelled'
      where booking_id = v_booking.id and status = 'active';

      insert into public.shifts (worker_id, booking_id, during)
      values (v_offer.worker_id, v_booking.id, v_offer.during)
      returning id into v_shift_id;
    exception when exclusion_violation then
      v_taken := true;
    end;
  end if;

  if v_taken then
    delete from public.slot_offers where request_id = p_request_id;
    update public.change_requests set status = 'new' where id = p_request_id;
    insert into public.audit_log (action, request_id, details)
    values ('assign_conflict', p_request_id, jsonb_build_object(
      'worker_id', v_offer.worker_id, 'during', v_offer.during::text,
      'note', 'asiakkaan valitsema aika ei enää vapaa'));
    return jsonb_build_object('ok', false, 'error', 'slot_taken');
  end if;

  update public.bookings
  set during = v_offer.during, tasks = coalesce(v_request.requested_tasks, v_booking.tasks)
  where id = v_booking.id;

  update public.change_requests
  set status = 'approved', decided_at = now()
  where id = p_request_id;

  delete from public.slot_offers where request_id = p_request_id;

  insert into public.audit_log (action, request_id, details)
  values ('slot_chosen', p_request_id, jsonb_build_object(
    'worker_id', v_offer.worker_id, 'shift_id', v_shift_id, 'during', v_offer.during::text));

  return jsonb_build_object('ok', true);
end;
$$;

-- None of the offered times suit the customer: the request goes back to the supervisor.
-- Returns {"ok": true} or {"ok": false, "error": request_not_found | request_not_open}.
create function public.decline_slots(p_request_id uuid) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_customer_id uuid := public.my_customer_id();
  v_request public.change_requests;
begin
  if v_customer_id is null then
    raise exception 'only a customer can decline the offered times' using errcode = '42501';
  end if;

  select * into v_request from public.change_requests
  where id = p_request_id and customer_id = v_customer_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'request_not_found');
  end if;
  if v_request.status <> 'awaiting_customer' then
    return jsonb_build_object('ok', false, 'error', 'request_not_open');
  end if;

  delete from public.slot_offers where request_id = p_request_id;
  update public.change_requests set status = 'new' where id = p_request_id;
  insert into public.audit_log (action, request_id) values ('slots_declined', p_request_id);

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- approve_skip: the supervisor approves skipping one regular visit
-- ---------------------------------------------------------------------------------------------

-- The booking and its shift are cancelled; the cancelled booking is the record of the skip.
-- Returns {"ok": true} or {"ok": false, "error": <code>} where code is request_not_found |
-- request_not_open | wrong_kind | booking_not_open.
create function public.approve_skip(p_request_id uuid) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_request public.change_requests;
  v_booking public.bookings;
begin
  if not public.is_supervisor() then
    raise exception 'only a supervisor can approve a skip' using errcode = '42501';
  end if;

  select * into v_request from public.change_requests where id = p_request_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'request_not_found');
  end if;
  if v_request.status <> 'new' then
    return jsonb_build_object('ok', false, 'error', 'request_not_open');
  end if;
  if v_request.kind <> 'skip' then
    return jsonb_build_object('ok', false, 'error', 'wrong_kind');
  end if;

  select * into v_booking from public.bookings where id = v_request.booking_id for update;
  if v_booking.status <> 'scheduled' or lower(v_booking.during) <= now() then
    return jsonb_build_object('ok', false, 'error', 'booking_not_open');
  end if;

  update public.shifts set status = 'cancelled'
  where booking_id = v_booking.id and status = 'active';
  update public.bookings set status = 'cancelled' where id = v_booking.id;
  update public.change_requests set status = 'approved', decided_at = now()
  where id = p_request_id;

  insert into public.audit_log (action, request_id, details)
  values ('skip_approved', p_request_id, jsonb_build_object('booking_id', v_booking.id));

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- reassign_regular_visit: a new regular cleaner from a date
-- ---------------------------------------------------------------------------------------------

-- The app has checked every hard constraint for the new cleaner and passes only the bookings
-- that fit (p_booking_ids). Each one gets the new cleaner's shift; one that would overlap
-- another shift keeps its old shift (savepoint per booking) and is reported as kept.
-- The agreement switches to the new cleaner only when at least one visit moves; otherwise
-- nothing changes (decided with the user at the plan 013 checkpoint).
-- Returns {"ok": true, "moved": [...], "kept": [...]} or {"ok": false, "error": <code>} where
-- code is visit_not_found | worker_not_found | same_worker | invalid_date | nothing_movable.
create function public.reassign_regular_visit(
  p_visit_id uuid,
  p_worker_id uuid,
  p_from date,
  p_booking_ids uuid[]
) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_visit public.regular_visits;
  v_booking public.bookings;
  v_moved uuid[] := '{}';
  v_kept uuid[] := '{}';
begin
  if not public.is_supervisor() then
    raise exception 'only a supervisor can change a regular cleaner' using errcode = '42501';
  end if;

  select * into v_visit from public.regular_visits where id = p_visit_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'visit_not_found');
  end if;
  if not exists (select 1 from public.workers where id = p_worker_id) then
    return jsonb_build_object('ok', false, 'error', 'worker_not_found');
  end if;
  if v_visit.worker_id = p_worker_id then
    return jsonb_build_object('ok', false, 'error', 'same_worker');
  end if;
  if p_from is null or p_from < (now() at time zone 'Europe/Helsinki')::date then
    return jsonb_build_object('ok', false, 'error', 'invalid_date');
  end if;

  for v_booking in
    select b.* from public.bookings b
    where b.regular_visit_id = p_visit_id
      and b.id = any (coalesce(p_booking_ids, '{}'))
      and b.status = 'scheduled'
      and lower(b.during) > now()
      and (lower(b.during) at time zone 'Europe/Helsinki')::date >= p_from
    order by lower(b.during)
    for update
  loop
    begin
      update public.shifts set status = 'cancelled'
      where booking_id = v_booking.id and status = 'active';
      insert into public.shifts (worker_id, booking_id, during)
      values (p_worker_id, v_booking.id, v_booking.during);
      v_moved := v_moved || v_booking.id;
    exception when exclusion_violation then
      v_kept := v_kept || v_booking.id;
    end;
  end loop;

  -- No shift changed in the loop when nothing moved, so returning here leaves everything as it was.
  if cardinality(v_moved) = 0 then
    return jsonb_build_object('ok', false, 'error', 'nothing_movable');
  end if;

  update public.regular_visits set worker_id = p_worker_id where id = p_visit_id;

  insert into public.audit_log (action, details)
  values ('regular_visit_reassigned', jsonb_build_object(
    'regular_visit_id', p_visit_id,
    'site_id', v_visit.site_id,
    'site_name', (select s.name from public.sites s where s.id = v_visit.site_id),
    'previous_worker_id', v_visit.worker_id,
    'worker_id', p_worker_id,
    'from', p_from,
    'moved', to_jsonb(v_moved),
    'kept', to_jsonb(v_kept)
  ));

  return jsonb_build_object('ok', true, 'moved', to_jsonb(v_moved), 'kept', to_jsonb(v_kept));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Customer read functions (own data only, first names only)
-- ---------------------------------------------------------------------------------------------

-- The caller's open offers. The cleaner is never returned; a regular cleaner's slot carries
-- only the first name (the part of the name before the first space).
create function public.my_slot_offers()
returns table (request_id uuid, during tstzrange, regular_first_name text)
language sql stable security definer
set search_path = ''
as $$
  select o.request_id, o.during,
    case when o.is_regular then split_part(w.name, ' ', 1) end
  from public.slot_offers o
  join public.change_requests r on r.id = o.request_id
  join public.workers w on w.id = o.worker_id
  where r.customer_id = (select public.my_customer_id())
    and r.status = 'awaiting_customer'
  order by lower(o.during)
$$;

-- The first name of the regular cleaner of each of the caller's sites. Same per-site rule as
-- pickRegularCleaner (plan 012): the visit with the earliest starts_on, then the lowest id.
create function public.my_regular_cleaners()
returns table (site_id uuid, first_name text)
language sql stable security definer
set search_path = ''
as $$
  select distinct on (v.site_id) v.site_id, split_part(w.name, ' ', 1)
  from public.regular_visits v
  join public.sites s on s.id = v.site_id
  join public.workers w on w.id = v.worker_id
  where s.customer_id = (select public.my_customer_id())
  order by v.site_id, v.starts_on, v.id
$$;

-- ---------------------------------------------------------------------------------------------
-- seed_demo: truncate also slot_offers (it references change_requests and workers)
-- ---------------------------------------------------------------------------------------------

-- Same as in 20261203000002 except the truncate list.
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
  truncate public.audit_log, public.slot_offers, public.change_requests, public.shifts,
    public.bookings,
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
    (w_timo, 'Timo Niemi', array['perus'], array['tyoturvallisuuskortti'], 2250),
    (w_laura, 'Laura Salo', array['perus', 'lattiat'], '{}', 1200),
    (w_elina, 'Elina Harju', array['perus', 'desinfiointi'],
      array['rokotussuoja_48'], 2250),
    (w_hanna, 'Hanna Lehto', array['perus', 'lattiat'], array['rokotussuoja_48'], 1800),
    (w_pekka, 'Pekka Mäki', array['perus', 'keittio', 'desinfiointi'],
      array['hygieniapassi', 'rokotussuoja_48'], 1200),
    (w_jussi, 'Jussi Aalto', array['perus', 'keittio'],
      array['hygieniapassi', 'turvallisuusselvitys'], 1800),
    (w_oona, 'Oona Rinne', array['perus'], '{}', 0),
    -- Home cleaners: no qualifications, so they never fit the scenario sites 1 and 4.
    (w_maija, 'Maija Korhonen', array['perus', 'keittio'], '{}', 1800),
    (w_ville, 'Ville Nieminen', array['perus'], '{}', 1500),
    (w_leena, 'Leena Mäkinen', array['perus', 'keittio'], '{}', 1200);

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

-- ---------------------------------------------------------------------------------------------
-- Execute rights
-- ---------------------------------------------------------------------------------------------

revoke execute on function
  public.propose_slots(uuid, jsonb),
  public.choose_slot(uuid, timestamptz),
  public.decline_slots(uuid),
  public.approve_skip(uuid),
  public.reassign_regular_visit(uuid, uuid, date, uuid[]),
  public.my_slot_offers(),
  public.my_regular_cleaners()
from public, anon;
grant execute on function
  public.propose_slots(uuid, jsonb),
  public.choose_slot(uuid, timestamptz),
  public.decline_slots(uuid),
  public.approve_skip(uuid),
  public.reassign_regular_visit(uuid, uuid, date, uuid[]),
  public.my_slot_offers(),
  public.my_regular_cleaners()
to authenticated;
