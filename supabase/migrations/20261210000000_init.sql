-- StudySpot: QR-based seat reservations for the Rectorate Library pilot.
--
-- Model
--   seats         static floor plan (24 seats on tables M-01..M-03)
--   reservations  one row per booking, owned by an auth user (history kept)
--   seat_status   denormalised live state per seat, readable by everyone and
--                 published to Realtime so the 2D map updates instantly
--
-- Rules carried over from the GLB300 prototype
--   * duration 30..180 min in 15 min steps
--   * one active reservation per user and per seat
--   * "looks empty" report: occupant has 30 min to confirm presence;
--     if nobody confirms, the seat is released and the occupant gets a
--     60 min reservation cooldown
--
-- All writes go through SECURITY DEFINER functions so the checks above are
-- atomic; clients never write to the tables directly.

create extension if not exists pg_cron with schema pg_catalog;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.seats (
  id            text primary key,                 -- 'RL-21' (printed on the QR label)
  number        smallint not null unique,
  table_id      text not null,                    -- 'M-03'
  side          text not null check (side in ('west', 'east')),
  row_index     smallint not null check (row_index between 0 and 3), -- 0 = north (window)
  power_strip   text,
  has_outlet    boolean not null default true,
  is_accessible boolean not null default false,
  is_active     boolean not null default true
);

create table public.reservations (
  id               uuid primary key default gen_random_uuid(),
  seat_id          text not null references public.seats (id),
  user_id          uuid not null references auth.users (id) on delete cascade,
  starts_at        timestamptz not null default now(),
  ends_at          timestamptz not null,
  ended_at         timestamptz,
  end_reason       text check (end_reason in ('checkout', 'expired', 'report_timeout')),
  reported_at      timestamptz,
  report_deadline  timestamptz,
  reported_by      uuid references auth.users (id) on delete set null,
  confirmed_at     timestamptz,
  created_at       timestamptz not null default now(),
  check (ends_at > starts_at),
  check ((ended_at is null) = (end_reason is null))
);

create unique index reservations_one_active_per_seat
  on public.reservations (seat_id) where ended_at is null;
create unique index reservations_one_active_per_user
  on public.reservations (user_id) where ended_at is null;
create index reservations_user_recent on public.reservations (user_id, created_at desc);
create index reservations_open on public.reservations (ends_at) where ended_at is null;

create table public.seat_status (
  seat_id          text primary key references public.seats (id) on delete cascade,
  status           text not null default 'available'
                     check (status in ('available', 'occupied', 'reported')),
  occupied_until   timestamptz,
  report_deadline  timestamptz,
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row level security: everyone may read the map, users read only their own
-- reservations, nobody writes directly.
-- ---------------------------------------------------------------------------

alter table public.seats enable row level security;
alter table public.reservations enable row level security;
alter table public.seat_status enable row level security;

create policy "seats are public" on public.seats
  for select to anon, authenticated using (true);

create policy "seat status is public" on public.seat_status
  for select to anon, authenticated using (true);

create policy "users read own reservations" on public.reservations
  for select to authenticated using ((select auth.uid()) = user_id);

revoke insert, update, delete on public.seats, public.seat_status, public.reservations
  from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Keep seat_status in sync with reservations
-- ---------------------------------------------------------------------------

create or replace function public.refresh_seat_status(p_seat_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.reservations;
begin
  select * into r
  from public.reservations
  where seat_id = p_seat_id and ended_at is null
  limit 1;

  insert into public.seat_status (seat_id, status, occupied_until, report_deadline, updated_at)
  values (
    p_seat_id,
    case
      when r.id is null then 'available'
      when r.report_deadline is not null and r.confirmed_at is null then 'reported'
      else 'occupied'
    end,
    r.ends_at,
    case when r.confirmed_at is null then r.report_deadline end,
    now()
  )
  on conflict (seat_id) do update
    set status = excluded.status,
        occupied_until = excluded.occupied_until,
        report_deadline = excluded.report_deadline,
        updated_at = excluded.updated_at
  where (public.seat_status.status, public.seat_status.occupied_until, public.seat_status.report_deadline)
        is distinct from (excluded.status, excluded.occupied_until, excluded.report_deadline);
end;
$$;

create or replace function public.reservations_sync_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.refresh_seat_status(new.seat_id);
  return null;
end;
$$;

create trigger reservations_sync_status
  after insert or update on public.reservations
  for each row execute function public.reservations_sync_status();

-- ---------------------------------------------------------------------------
-- Sweep: close reservations whose time ran out or whose report went unanswered.
-- Called by every RPC (so state is always exact) and by pg_cron every minute
-- (so the map updates over Realtime even when nobody is acting).
-- ---------------------------------------------------------------------------

create or replace function public.sweep_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n_timeout integer;
  n_expired integer;
begin
  update public.reservations
     set ended_at = report_deadline, end_reason = 'report_timeout'
   where ended_at is null
     and confirmed_at is null
     and report_deadline is not null
     and report_deadline <= now()
     and report_deadline < ends_at;
  get diagnostics n_timeout = row_count;

  update public.reservations
     set ended_at = ends_at, end_reason = 'expired'
   where ended_at is null
     and ends_at <= now();
  get diagnostics n_expired = row_count;

  return n_timeout + n_expired;
end;
$$;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  return uid;
end;
$$;

-- Cooldown end for a user, or null. A report that timed out blocks new
-- reservations for 60 minutes after the seat was released.
create or replace function public.user_cooldown_until(p_user uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select max(ended_at) + interval '60 minutes'
  from public.reservations
  where user_id = p_user
    and end_reason = 'report_timeout'
    and ended_at + interval '60 minutes' > now();
$$;

-- ---------------------------------------------------------------------------
-- Public RPCs
-- ---------------------------------------------------------------------------

create or replace function public.reserve_seat(p_seat_id text, p_minutes integer)
returns public.reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  cooldown timestamptz;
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

  cooldown := public.user_cooldown_until(uid);
  if cooldown is not null then
    raise exception 'COOLDOWN' using errcode = 'P0001', detail = cooldown::text;
  end if;

  if exists (select 1 from public.reservations where user_id = uid and ended_at is null) then
    raise exception 'ALREADY_HAS_RESERVATION' using errcode = 'P0001';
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

create or replace function public.end_reservation()
returns public.reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  r public.reservations;
begin
  perform public.sweep_reservations();

  update public.reservations
     set ended_at = now(), end_reason = 'checkout'
   where user_id = uid and ended_at is null
  returning * into r;

  if r.id is null then
    raise exception 'NO_ACTIVE_RESERVATION' using errcode = 'P0001';
  end if;
  return r;
end;
$$;

-- Extend the caller's reservation. The seat can be held at most 180 min from now.
create or replace function public.extend_reservation(p_minutes integer)
returns public.reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  r public.reservations;
begin
  if p_minutes is null or p_minutes < 15 or p_minutes > 60 or p_minutes % 15 <> 0 then
    raise exception 'INVALID_DURATION' using errcode = '22023';
  end if;

  perform public.sweep_reservations();

  select * into r from public.reservations
   where user_id = uid and ended_at is null
   for update;

  if r.id is null then
    raise exception 'NO_ACTIVE_RESERVATION' using errcode = 'P0001';
  end if;
  if r.report_deadline is not null and r.confirmed_at is null then
    raise exception 'CONFIRM_FIRST' using errcode = 'P0001';
  end if;
  if r.ends_at + make_interval(mins => p_minutes) > now() + interval '180 minutes' then
    raise exception 'EXTEND_LIMIT' using errcode = 'P0001';
  end if;

  update public.reservations
     set ends_at = ends_at + make_interval(mins => p_minutes)
   where id = r.id
  returning * into r;
  return r;
end;
$$;

-- Someone at the library says the seat looks empty.
create or replace function public.report_vacant(p_seat_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  r public.reservations;
begin
  perform public.sweep_reservations();

  select * into r from public.reservations
   where seat_id = p_seat_id and ended_at is null
   for update;

  if r.id is null then
    raise exception 'SEAT_ALREADY_FREE' using errcode = 'P0001';
  end if;
  if r.user_id = uid then
    raise exception 'OWN_SEAT' using errcode = 'P0001';
  end if;
  if r.report_deadline is not null and r.confirmed_at is null then
    raise exception 'ALREADY_REPORTED' using errcode = 'P0001';
  end if;
  if r.ends_at - now() <= interval '30 minutes' then
    raise exception 'ENDS_SOON' using errcode = 'P0001', detail = r.ends_at::text;
  end if;

  update public.reservations
     set reported_at = now(),
         report_deadline = now() + interval '30 minutes',
         reported_by = uid,
         confirmed_at = null
   where id = r.id;
end;
$$;

-- The occupant answers a report: "I'm here".
create or replace function public.confirm_presence()
returns public.reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  r public.reservations;
begin
  perform public.sweep_reservations();

  update public.reservations
     set confirmed_at = now()
   where user_id = uid
     and ended_at is null
     and report_deadline is not null
     and confirmed_at is null
  returning * into r;

  if r.id is null then
    raise exception 'NO_OPEN_REPORT' using errcode = 'P0001';
  end if;
  return r;
end;
$$;

-- Everything the signed-in user's UI needs about themselves.
create or replace function public.get_my_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  r public.reservations;
begin
  perform public.sweep_reservations();

  select * into r from public.reservations where user_id = uid and ended_at is null;

  return jsonb_build_object(
    'reservation', case when r.id is null then null else jsonb_build_object(
      'id', r.id,
      'seat_id', r.seat_id,
      'starts_at', r.starts_at,
      'ends_at', r.ends_at,
      'report_deadline', case when r.confirmed_at is null then r.report_deadline end
    ) end,
    'cooldown_until', public.user_cooldown_until(uid)
  );
end;
$$;

-- Lock down function execution.
revoke execute on function
  public.refresh_seat_status(text),
  public.reservations_sync_status(),
  public.sweep_reservations(),
  public.user_cooldown_until(uuid)
from public, anon, authenticated;

revoke execute on function
  public.reserve_seat(text, integer),
  public.end_reservation(),
  public.extend_reservation(integer),
  public.report_vacant(text),
  public.confirm_presence(),
  public.get_my_state()
from public, anon;

grant execute on function
  public.reserve_seat(text, integer),
  public.end_reservation(),
  public.extend_reservation(integer),
  public.report_vacant(text),
  public.confirm_presence(),
  public.get_my_state()
to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime + background sweep
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.seat_status;

select cron.schedule(
  'studyspot-sweep-reservations',
  '* * * * *',
  $$select public.sweep_reservations()$$
);

-- ---------------------------------------------------------------------------
-- Floor plan: Rectorate Library, tables M-01..M-03, seats 1..24.
-- Per table: west side rows 0..3, then east side rows 0..3 (row 0 = window).
-- Each table has two tabletop power strips (north half / south half).
-- Seat 24 (M-03 east, entrance end) is the designated accessible seat.
-- ---------------------------------------------------------------------------

insert into public.seats (id, number, table_id, side, row_index, power_strip, is_accessible)
select
  'RL-' || lpad(n::text, 2, '0'),
  n,
  'M-0' || (t + 1),
  case when (n - 1) % 8 < 4 then 'west' else 'east' end,
  (n - 1) % 4,
  'P-0' || (t * 2 + case when (n - 1) % 4 < 2 then 2 else 1 end),
  n = 24
from generate_series(1, 24) as n,
     lateral (select (n - 1) / 8 as t) as tt;

insert into public.seat_status (seat_id) select id from public.seats;
