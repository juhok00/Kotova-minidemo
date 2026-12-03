-- Plan 014 (BUG-003): reset the demo data at login, but only when it is stale.
--
-- The seeded scenarios are built around the moment of the last reset. On the hosted demo that
-- can be days before an evaluator logs in, and then the short-notice scenarios have already
-- started. Resetting on every login would wipe a customer's request when switching to the
-- supervisor login, so this resets only when the data can no longer be shown as designed.

-- Stale = an unhandled ('new') request whose booking has already started: it can no longer be
-- handled, so the demo is broken anyway. Any logged-in user may call this; the only thing they
-- can trigger is a re-seed of stale data, which the supervisor login can do at any time anyway.
-- Returns true when it reset the data.
create function public.reset_demo_if_stale() returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'login required' using errcode = '42501';
  end if;

  -- Two logins at the same moment: the second one waits here and then sees fresh data.
  perform pg_advisory_xact_lock(hashtext('reset_demo_if_stale'));

  if not exists (
    select 1
    from public.change_requests r
    join public.bookings b on b.id = r.booking_id
    where r.status = 'new' and lower(b.during) <= now()
  ) then
    return false;
  end if;

  perform public.ensure_demo_users();
  perform public.seed_demo(now());

  insert into public.audit_log (action) values ('demo_reset');
  return true;
end;
$$;

revoke execute on function public.reset_demo_if_stale() from public, anon;
grant execute on function public.reset_demo_if_stale() to authenticated;
