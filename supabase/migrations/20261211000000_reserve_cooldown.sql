-- Anti-spam: a user can take a new seat only 15 minutes after their previous
-- reservation started. Grabbing a seat and releasing it right away therefore
-- blocks the next booking for the rest of those 15 minutes, while someone who
-- studied for hours is not affected.
--
-- This sits next to the existing 60 min cooldown after a seat was released by
-- reports. user_cooldown() returns whichever ends later, and why.

create or replace function public.user_cooldown(p_user uuid, out until timestamptz, out reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.until, c.reason
  from (
    select max(ended_at) + interval '60 minutes' as until, 'report' as reason
      from public.reservations
     where user_id = p_user and end_reason in ('report_timeout', 'reported_empty')
    union all
    select max(starts_at) + interval '15 minutes', 'recent'
      from public.reservations
     where user_id = p_user
  ) c
  where c.until > now()
  order by c.until desc
  limit 1;
$$;

create or replace function public.user_cooldown_until(p_user uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select until from public.user_cooldown(p_user);
$$;

create or replace function public.reserve_seat(p_seat_id text, p_minutes integer)
returns public.reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  cd record;
  seat public.seats;
  r public.reservations;
begin
  if p_minutes is null or p_minutes < 30 or p_minutes > 180 or p_minutes % 15 <> 0 then
    raise exception 'INVALID_DURATION' using errcode = '22023';
  end if;

  perform public.sweep_reservations();

  select * into seat from public.seats where id = p_seat_id;
  if seat.id is null or not seat.is_active then
    raise exception 'SEAT_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- An active reservation is the more useful message, so check it first.
  if exists (select 1 from public.reservations where user_id = uid and ended_at is null) then
    raise exception 'ALREADY_HAS_RESERVATION' using errcode = 'P0001';
  end if;

  select * into cd from public.user_cooldown(uid);
  if cd.until is not null then
    raise exception 'COOLDOWN' using errcode = 'P0001', detail = cd.until::text, hint = cd.reason;
  end if;

  begin
    insert into public.reservations (seat_id, user_id, ends_at)
    values (p_seat_id, uid, now() + make_interval(mins => p_minutes))
    returning * into r;
  exception when unique_violation then
    -- Lost a race with another user (or a double tap of our own).
    if exists (select 1 from public.reservations where user_id = uid and ended_at is null) then
      raise exception 'ALREADY_HAS_RESERVATION' using errcode = 'P0001';
    end if;
    raise exception 'SEAT_TAKEN' using errcode = 'P0001';
  end;

  return r;
end;
$$;

create or replace function public.get_my_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  r public.reservations;
  cd record;
begin
  perform public.sweep_reservations();

  select * into r from public.reservations where user_id = uid and ended_at is null;
  select * into cd from public.user_cooldown(uid);

  return jsonb_build_object(
    'reservation', case when r.id is null then null else jsonb_build_object(
      'id', r.id,
      'seat_id', r.seat_id,
      'starts_at', r.starts_at,
      'ends_at', r.ends_at,
      'report_deadline', case when r.confirmed_at is null then r.report_deadline end,
      'notices', coalesce((
        select jsonb_agg(jsonb_build_object('kind', sr.kind, 'note', sr.note, 'created_at', sr.created_at)
                         order by sr.created_at desc)
        from public.seat_reports sr
        where sr.reservation_id = r.id and sr.kind <> 'empty'
      ), '[]'::jsonb)
    ) end,
    'cooldown_until', cd.until,
    'cooldown_reason', cd.reason
  );
end;
$$;

revoke execute on function public.user_cooldown(uuid), public.user_cooldown_until(uuid) from public, anon, authenticated;
