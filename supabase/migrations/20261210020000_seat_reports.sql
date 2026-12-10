-- Seat reports: anyone signed in can report someone else's seat.
--
--   empty  "the seat looks empty". The first one opens the 30 min "I'm here"
--          window (as before). A second empty report from a different user
--          while that window is open releases the seat immediately and the
--          occupant gets the 60 min cooldown.
--   noise  someone is being loud            } logged and shown to the occupant,
--   other  free text (e.g. bags left etc.)  } the seat is not released
--
-- A user can report the same reservation only once per kind, so one person
-- can never release a seat alone.

create table public.seat_reports (
  id              uuid primary key default gen_random_uuid(),
  seat_id         text not null references public.seats (id),
  reservation_id  uuid not null references public.reservations (id) on delete cascade,
  reporter_id     uuid not null references auth.users (id) on delete cascade,
  kind            text not null check (kind in ('empty', 'noise', 'other')),
  note            text check (char_length(note) <= 200),
  created_at      timestamptz not null default now(),
  unique (reservation_id, reporter_id, kind)
);

create index seat_reports_reservation on public.seat_reports (reservation_id, created_at desc);

alter table public.seat_reports enable row level security;

create policy "reporters read own reports" on public.seat_reports
  for select to authenticated using ((select auth.uid()) = reporter_id);

revoke insert, update, delete on public.seat_reports from anon, authenticated;

-- New way for a reservation to end.
alter table public.reservations drop constraint reservations_end_reason_check;
alter table public.reservations add constraint reservations_end_reason_check
  check (end_reason in ('checkout', 'expired', 'report_timeout', 'reported_empty'));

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
    and end_reason in ('report_timeout', 'reported_empty')
    and ended_at + interval '60 minutes' > now();
$$;

-- Returns 'opened' (grace window started), 'released' (second empty report)
-- or 'logged' (noise / other).
create or replace function public.report_seat(p_seat_id text, p_kind text, p_note text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.require_user();
  r public.reservations;
  note text := nullif(btrim(coalesce(p_note, '')), '');
  report_open boolean;
begin
  if p_kind is null or p_kind not in ('empty', 'noise', 'other') then
    raise exception 'INVALID_KIND' using errcode = '22023';
  end if;
  if note is not null and char_length(note) > 200 then
    raise exception 'NOTE_TOO_LONG' using errcode = '22023';
  end if;
  if p_kind = 'other' and note is null then
    raise exception 'NOTE_REQUIRED' using errcode = '22023';
  end if;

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

  report_open := r.report_deadline is not null and r.confirmed_at is null;

  if p_kind = 'empty' and not report_open and r.ends_at - now() <= interval '30 minutes' then
    raise exception 'ENDS_SOON' using errcode = 'P0001', detail = r.ends_at::text;
  end if;

  begin
    insert into public.seat_reports (seat_id, reservation_id, reporter_id, kind, note)
    values (p_seat_id, r.id, uid, p_kind, note);
  exception when unique_violation then
    raise exception 'ALREADY_REPORTED_BY_YOU' using errcode = 'P0001';
  end;

  if p_kind <> 'empty' then
    return 'logged';
  end if;

  if report_open then
    -- Second, independent "looks empty" report: release now.
    update public.reservations
       set ended_at = now(), end_reason = 'reported_empty'
     where id = r.id;
    return 'released';
  end if;

  update public.reservations
     set reported_at = now(),
         report_deadline = now() + interval '30 minutes',
         reported_by = uid,
         confirmed_at = null
   where id = r.id;
  return 'opened';
end;
$$;

-- The old single-purpose entry point is replaced by report_seat.
drop function public.report_vacant(text);

-- Occupant view now also carries reports about the current reservation
-- (kind, note, time; never who sent them).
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
      'report_deadline', case when r.confirmed_at is null then r.report_deadline end,
      'notices', coalesce((
        select jsonb_agg(jsonb_build_object('kind', sr.kind, 'note', sr.note, 'created_at', sr.created_at)
                         order by sr.created_at desc)
        from public.seat_reports sr
        where sr.reservation_id = r.id and sr.kind <> 'empty'
      ), '[]'::jsonb)
    ) end,
    'cooldown_until', public.user_cooldown_until(uid)
  );
end;
$$;

revoke execute on function public.report_seat(text, text, text) from public, anon;
grant execute on function public.report_seat(text, text, text) to authenticated;
revoke execute on function public.user_cooldown_until(uuid) from public, anon, authenticated;
