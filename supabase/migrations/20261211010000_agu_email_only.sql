-- Only AGÜ accounts: exactly username@agu.edu.tr (no subdomains, no other domains).
--
-- 1. New accounts: a trigger on auth.users rejects any other address, so the
--    rule holds even if someone calls the Auth API directly.
-- 2. Existing accounts: require_user(), which every reservation/report RPC
--    calls first, also checks the email in the caller's JWT.

create or replace function public.is_allowed_email(p_email text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(lower(btrim(p_email)) ~ '^[^@\s]+@agu\.edu\.tr$', false);
$$;

create or replace function public.enforce_agu_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_allowed_email(new.email) then
    raise exception 'EMAIL_DOMAIN_NOT_ALLOWED' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger enforce_agu_email
  before insert or update of email on auth.users
  for each row execute function public.enforce_agu_email();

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
  if not public.is_allowed_email(auth.jwt() ->> 'email') then
    raise exception 'EMAIL_DOMAIN_NOT_ALLOWED' using errcode = '42501';
  end if;
  return uid;
end;
$$;

revoke execute on function public.enforce_agu_email() from public, anon, authenticated;
