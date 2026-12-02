-- Plan 002: row level security and grants.
-- Least privilege: the API roles may only read (filtered by RLS) and customers may insert a
-- change request. Every other write goes through a security definer RPC that checks the role.

-- Role and customer come from app_metadata in the JWT. Users cannot edit app_metadata, and the
-- proxy reads the same claims, so the app and the database agree on who the user is.
create function public.is_supervisor() returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role', '') = 'supervisor'
$$;

create function public.my_customer_id() returns uuid
language sql stable
set search_path = ''
as $$
  select case
    when (select auth.jwt()) -> 'app_metadata' ->> 'role' = 'customer'
      then nullif((select auth.jwt()) -> 'app_metadata' ->> 'customer_id', '')::uuid
  end
$$;

-- Supabase grants everything on public tables to the API roles by default. Start from nothing.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
-- Tables added by later migrations also start with no API access and must be granted explicitly.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

grant select on all tables in schema public to authenticated;
-- Customers file requests. Only these columns: customer_id, status, urgency and the audit
-- fields are set by defaults and triggers, never by the client.
grant insert (booking_id, kind, requested_start, requested_duration_minutes, requested_tasks,
  customer_note) on public.change_requests to authenticated;

alter table public.customers enable row level security;
alter table public.sites enable row level security;
alter table public.workers enable row level security;
alter table public.worker_availability enable row level security;
alter table public.reserve_slots enable row level security;
alter table public.absences enable row level security;
alter table public.bookings enable row level security;
alter table public.shifts enable row level security;
alter table public.change_requests enable row level security;
alter table public.audit_log enable row level security;

-- Data both roles can see (customers only their own rows).
create policy customers_select on public.customers for select to authenticated
  using ((select public.is_supervisor()) or id = (select public.my_customer_id()));

create policy sites_select on public.sites for select to authenticated
  using ((select public.is_supervisor()) or customer_id = (select public.my_customer_id()));

create policy bookings_select on public.bookings for select to authenticated
  using (
    (select public.is_supervisor())
    or exists (
      select 1 from public.sites s
      where s.id = bookings.site_id and s.customer_id = (select public.my_customer_id())
    )
  );

create policy change_requests_select on public.change_requests for select to authenticated
  using ((select public.is_supervisor()) or customer_id = (select public.my_customer_id()));

-- A customer may request a change only on their own booking that is still scheduled and has
-- not started, and only to a future start time. customer_id is filled in by a before-insert
-- trigger, which runs before this check.
create policy change_requests_insert on public.change_requests for insert to authenticated
  with check (
    customer_id = (select public.my_customer_id())
    and status = 'new'
    and (change_requests.requested_start is null or change_requests.requested_start > now())
    and exists (
      select 1
      from public.bookings b
      join public.sites s on s.id = b.site_id
      where b.id = change_requests.booking_id
        and s.customer_id = (select public.my_customer_id())
        and b.status = 'scheduled'
        and lower(b.during) > now()
    )
  );

-- Cleaner data and the audit log: supervisor only. Customers never see who cleans (privacy).
create policy workers_select on public.workers for select to authenticated
  using ((select public.is_supervisor()));
create policy worker_availability_select on public.worker_availability for select
  to authenticated using ((select public.is_supervisor()));
create policy reserve_slots_select on public.reserve_slots for select to authenticated
  using ((select public.is_supervisor()));
create policy absences_select on public.absences for select to authenticated
  using ((select public.is_supervisor()));
create policy shifts_select on public.shifts for select to authenticated
  using ((select public.is_supervisor()));
create policy audit_log_select on public.audit_log for select to authenticated
  using ((select public.is_supervisor()));
