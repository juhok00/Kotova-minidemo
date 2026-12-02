-- Plan 006: exception handling.
-- 1. assign_shift refuses a request whose requested start is no longer in the future (BUG-002).
--    Same signature and body as in 20261202000003, plus that one check; grants are kept by
--    create or replace.
-- 2. reject_request: the supervisor rejects an open request with a reason the customer sees.

create or replace function public.assign_shift(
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

  -- A move to a time that has already passed cannot be assigned (BUG-002).
  if v_start <= now() then
    return jsonb_build_object('ok', false, 'error', 'requested_time_passed');
  end if;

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

-- Rejects an open request. The reason is stored in decision_reason, which the customer sees.
-- Returns {"ok": true} or {"ok": false, "error": <code>} where code is
-- reason_required | request_not_found | request_not_open.
create function public.reject_request(p_request_id uuid, p_reason text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_request public.change_requests;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not public.is_supervisor() then
    raise exception 'only a supervisor can reject requests' using errcode = '42501';
  end if;
  if char_length(v_reason) not between 1 and 1000 then
    return jsonb_build_object('ok', false, 'error', 'reason_required');
  end if;

  select * into v_request from public.change_requests where id = p_request_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'request_not_found');
  end if;
  if v_request.status not in ('new', 'awaiting_customer') then
    return jsonb_build_object('ok', false, 'error', 'request_not_open');
  end if;

  update public.change_requests
  set status = 'rejected', decision_reason = v_reason, decided_at = now()
  where id = p_request_id;

  insert into public.audit_log (action, request_id, details)
  values ('rejected', p_request_id, jsonb_build_object('reason', v_reason));

  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.reject_request(uuid, text) from public, anon;
grant execute on function public.reject_request(uuid, text) to authenticated;
