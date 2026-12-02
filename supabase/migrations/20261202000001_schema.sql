-- Plan 002: domain tables for the cleaning demo.
-- All times are timestamptz. Ranges are tstzrange with the default [) bounds and are shown to
-- users in Europe/Helsinki. Access rules live in the next migration (RLS and grants).

create extension if not exists btree_gist with schema extensions;

-- Fixed vocabularies. The matching logic (plan 003) maps tasks to skills in TypeScript and must
-- use exactly these values. Kept as SQL functions so every check constraint shares one list.
create function public.allowed_qualifications() returns text[]
language sql immutable as $$
  select array['hygieniapassi', 'turvallisuusselvitys', 'tyoturvallisuuskortti', 'rokotussuoja_48']
$$;

create function public.allowed_skills() returns text[]
language sql immutable as $$
  select array['perus', 'ikkunat', 'lattiat', 'keittio', 'desinfiointi']
$$;

create function public.allowed_tasks() returns text[]
language sql immutable as $$
  select array['perussiivous', 'ikkunanpesu', 'lattianhoito', 'keittiosiivous', 'tehodesinfiointi']
$$;

-- A bounded, non-empty range. lower() and upper() are null for an unbounded side, so the
-- explicit null checks matter (a check constraint passes when it evaluates to null).
create function public.is_bounded_range(r tstzrange) returns boolean
language sql immutable as $$
  select lower(r) is not null and upper(r) is not null and lower(r) < upper(r)
$$;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '')
);

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  address text not null,
  -- Travel buffer applies between shifts at sites in different areas (plan 003).
  area text not null check (btrim(area) <> ''),
  required_qualifications text[] not null default '{}'
    check (required_qualifications <@ public.allowed_qualifications())
);
create index sites_customer_id_idx on public.sites (customer_id);

create table public.workers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  skills text[] not null default '{}' check (skills <@ public.allowed_skills()),
  -- Vaccination is health data: only the yes/no qualification rokotussuoja_48 is stored.
  qualifications text[] not null default '{}'
    check (qualifications <@ public.allowed_qualifications()),
  contract_minutes_per_week integer not null
    check (contract_minutes_per_week between 0 and 48 * 60)
);

-- Weekly pattern in Helsinki local time (ISO weekday: 1 = Monday, 7 = Sunday).
create table public.worker_availability (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers (id) on delete cascade,
  iso_weekday smallint not null check (iso_weekday between 1 and 7),
  start_local time not null,
  end_local time not null,
  check (start_local < end_local)
);
create index worker_availability_worker_id_idx on public.worker_availability (worker_id);

-- Windows where a cleaner has volunteered for extra work (consent to go over contract hours).
create table public.reserve_slots (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers (id) on delete cascade,
  during tstzrange not null check (public.is_bounded_range(during))
);
create index reserve_slots_worker_id_idx on public.reserve_slots (worker_id);

create table public.absences (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers (id) on delete cascade,
  during tstzrange not null check (public.is_bounded_range(during)),
  reason text not null default ''
);
create index absences_worker_id_idx on public.absences (worker_id);

-- What the customer ordered. "Started" and "done" are derived from the time, not stored.
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  during tstzrange not null check (public.is_bounded_range(during)),
  tasks text[] not null check (cardinality(tasks) > 0 and tasks <@ public.allowed_tasks()),
  status text not null default 'scheduled' check (status in ('scheduled', 'cancelled'))
);
create index bookings_site_id_idx on public.bookings (site_id);

-- Who does the work. A cleaner can never hold two overlapping active shifts: the exclusion
-- constraint is the last line of defence against double booking (two tabs, two supervisors).
create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers (id) on delete cascade,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  during tstzrange not null check (public.is_bounded_range(during)),
  status text not null default 'active' check (status in ('active', 'cancelled')),
  constraint shifts_no_overlap
    exclude using gist (worker_id with =, during with &&) where (status = 'active')
);
create index shifts_booking_id_idx on public.shifts (booking_id);

-- A customer's request to move a booking or change its scope. There is deliberately no worker
-- column here: customers can read their requests and must never learn who was assigned.
create table public.change_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  kind text not null check (kind in ('move', 'scope')),
  requested_start timestamptz,
  requested_duration_minutes integer check (requested_duration_minutes between 30 and 12 * 60),
  requested_tasks text[]
    check (cardinality(requested_tasks) > 0 and requested_tasks <@ public.allowed_tasks()),
  customer_note text not null default '' check (char_length(customer_note) <= 1000),
  status text not null default 'new'
    check (status in ('new', 'awaiting_customer', 'approved', 'rejected', 'cancelled')),
  -- Stored for history only. The live urgency is computed at read time (plan 003).
  urgency_at_creation text not null check (urgency_at_creation in ('advance', 'short_notice')),
  proposed_slots tstzrange[],
  decision_reason text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  constraint change_requests_kind_fields check (
    (kind = 'move' and requested_start is not null)
    or (kind = 'scope' and (requested_duration_minutes is not null or requested_tasks is not null))
  )
);
create index change_requests_booking_id_idx on public.change_requests (booking_id);
create index change_requests_customer_id_idx on public.change_requests (customer_id);
-- At most one open request per booking.
create unique index change_requests_one_open_per_booking
  on public.change_requests (booking_id) where (status in ('new', 'awaiting_customer'));

create table public.audit_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id uuid default auth.uid(),
  action text not null check (action in (
    'request_created', 'assigned', 'override_assigned', 'assign_conflict',
    'proposed', 'rejected', 'slot_chosen', 'demo_reset'
  )),
  request_id uuid references public.change_requests (id) on delete set null,
  details jsonb not null default '{}'
);
create index audit_log_request_id_idx on public.audit_log (request_id);
