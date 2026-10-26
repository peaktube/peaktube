-- Site admins, matched by sign-in email so an admin is recognized on first
-- sign-in. RLS with no policies: only the service role can read or change it.
create table public.admins (
  email text primary key check (email = lower(email))
);
alter table public.admins enable row level security;

-- Make yourself an admin after applying this (use your own sign-in email):
--   insert into public.admins (email) values ('you@example.com');

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where email = lower(auth.jwt() ->> 'email'))
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
