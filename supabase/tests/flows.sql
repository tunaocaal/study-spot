-- Smoke test of the reservation rules. Runs in a transaction and rolls back.
-- psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/flows.sql
begin;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'a@agu.edu.tr', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'b@agu.edu.tr', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000c', 'c@agu.edu.tr', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000d', 'd@agu.edu.tr', 'authenticated', 'authenticated');

create or replace function pg_temp.as_user(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'email', right(uid, 1) || '@agu.edu.tr')::text, true);
$$;
create or replace function pg_temp.expect_error(sql text, code text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'expected % but call succeeded: %', code, sql;
exception when others then
  if sqlerrm <> code then raise exception 'expected %, got %', code, sqlerrm; end if;
  raise notice 'ok: % -> %', sql, code;
end $$;

-- AGÜ-only accounts: exactly username@agu.edu.tr
select pg_temp.expect_error($$insert into auth.users (id, email, aud, role) values (gen_random_uuid(), 'x@gmail.com', 'authenticated', 'authenticated')$$, 'EMAIL_DOMAIN_NOT_ALLOWED');
select pg_temp.expect_error($$insert into auth.users (id, email, aud, role) values (gen_random_uuid(), 'x@agu.edu.tr.evil.com', 'authenticated', 'authenticated')$$, 'EMAIL_DOMAIN_NOT_ALLOWED');
select pg_temp.expect_error($$insert into auth.users (id, email, aud, role) values (gen_random_uuid(), 'x@ogrenci.agu.edu.tr', 'authenticated', 'authenticated')$$, 'EMAIL_DOMAIN_NOT_ALLOWED');
select pg_temp.expect_error($$insert into auth.users (id, email, aud, role) values (gen_random_uuid(), 'x@y@agu.edu.tr', 'authenticated', 'authenticated')$$, 'EMAIL_DOMAIN_NOT_ALLOWED');
insert into auth.users (id, email, aud, role) values ('00000000-0000-0000-0000-00000000000e', 'E.Student@AGU.edu.tr', 'authenticated', 'authenticated');

set local role authenticated;

-- An account whose JWT email isn't AGÜ (e.g. created before the rule) can't act
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000e', 'role', 'authenticated', 'email', 'old@gmail.com')::text, true);
select pg_temp.expect_error($$select reserve_seat('RL-21', 60)$$, 'EMAIL_DOMAIN_NOT_ALLOWED');

-- A reserves RL-21 for 60 min
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select seat_id, ends_at - starts_at as dur from reserve_seat('RL-21', 60);
select pg_temp.expect_error($$select reserve_seat('RL-22', 60)$$, 'ALREADY_HAS_RESERVATION');
select pg_temp.expect_error($$select reserve_seat('RL-22', 20)$$, 'INVALID_DURATION');
select pg_temp.expect_error($$select reserve_seat('RL-05', 60)$$, 'SEAT_NOT_FOUND'); -- outside the pilot
select pg_temp.expect_error($$select report_seat('RL-21', 'empty')$$, 'OWN_SEAT');

-- B cannot take it, B reports it
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect_error($$select reserve_seat('RL-21', 30)$$, 'SEAT_TAKEN');
select report_seat('RL-21', 'empty');
select pg_temp.expect_error($$select report_seat('RL-21', 'empty')$$, 'ALREADY_REPORTED_BY_YOU');
select pg_temp.expect_error($$select confirm_presence()$$, 'NO_OPEN_REPORT');
select status from seat_status where seat_id = 'RL-21';

-- A cannot extend while reported, confirms, then extends
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.expect_error($$select extend_reservation(30)$$, 'CONFIRM_FIRST');
select confirmed_at is not null as confirmed from confirm_presence();
select status from seat_status where seat_id = 'RL-21';
select ends_at - starts_at as dur from extend_reservation(60);
select ends_at - starts_at as dur from extend_reservation(60); -- now exactly 180 min from now
select pg_temp.expect_error($$select extend_reservation(15)$$, 'EXTEND_LIMIT');
select get_my_state() -> 'reservation' ->> 'seat_id' as my_seat;

-- B already reported this reservation; C reports; deadline passes -> released + cooldown for A
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect_error($$select report_seat('RL-21', 'empty')$$, 'ALREADY_REPORTED_BY_YOU');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select report_seat('RL-21', 'empty');
reset role;
update reservations set report_deadline = now() - interval '1 second', reported_at = now() - interval '31 minutes'
 where seat_id = 'RL-21' and ended_at is null;
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select get_my_state();
select pg_temp.expect_error($$select reserve_seat('RL-23', 60)$$, 'COOLDOWN');
select status from seat_status where seat_id = 'RL-21';

-- B grabs it; B checks out
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select seat_id from reserve_seat('RL-21', 30);
select end_reason from end_reservation();
select pg_temp.expect_error($$select end_reservation()$$, 'NO_ACTIVE_RESERVATION');

-- Anti-spam: B just took and released a seat -> 15 min before the next one
select pg_temp.expect_error($$select reserve_seat('RL-23', 60)$$, 'COOLDOWN');
select get_my_state() ->> 'cooldown_reason' as b_cooldown_reason;
reset role;
update reservations set starts_at = starts_at - interval '16 minutes'
 where user_id = '00000000-0000-0000-0000-00000000000b';
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select seat_id as after_15_min from reserve_seat('RL-23', 60);
select end_reason from end_reservation();

-- Two independent "empty" reports release the seat at once; noise is only logged
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select seat_id from reserve_seat('RL-22', 120);
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select report_seat('RL-22', 'noise') as noise;
select pg_temp.expect_error($$select report_seat('RL-22', 'other')$$, 'NOTE_REQUIRED');
select report_seat('RL-22', 'other', 'Masada yemek yiyor') as other;
select pg_temp.expect_error($$select report_seat('RL-22', 'shout')$$, 'INVALID_KIND');
select report_seat('RL-22', 'empty') as first_empty;
select status from seat_status where seat_id = 'RL-22';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select jsonb_array_length(get_my_state() -> 'reservation' -> 'notices') as notices_for_occupant;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select report_seat('RL-22', 'empty') as second_empty;
select status from seat_status where seat_id = 'RL-22';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select (get_my_state() ->> 'cooldown_until') is not null as occupant_in_cooldown;
select pg_temp.expect_error($$select reserve_seat('RL-24', 60)$$, 'COOLDOWN');

-- RLS: B sees only own rows; anon cannot call RPCs
select count(*) as b_rows from reservations;
select count(*) as b_reports from seat_reports;
reset role;
set local role anon;
select pg_temp.expect_error($$select reserve_seat('RL-01', 60)$$, 'permission denied for function reserve_seat');
select count(*) as anon_status_rows from seat_status;
rollback;
