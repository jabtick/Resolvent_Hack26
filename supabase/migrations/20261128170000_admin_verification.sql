-- Admins verify organizers (owner: Bogi, security).
--
-- * Who is an admin lives in private.admins. The private schema is not exposed by the API,
--   so nobody can read or change the list from the site. Add an admin only by SQL
--   (Dashboard -> SQL Editor), see the example at the bottom.
-- * The site calls three functions. Each one checks that the caller is an admin first,
--   so a normal user gets "permission denied" even if they call them by hand.
-- * Every decision is logged in private.verification_log (who, what, when).

create table if not exists private.admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

create table if not exists private.verification_log (
  id          bigint generated always as identity primary key,
  admin_id    uuid references auth.users (id) on delete set null,
  profile_id  uuid not null,
  old_status  public.verification_status,
  new_status  public.verification_status not null,
  created_at  timestamptz not null default now()
);

revoke all on private.admins, private.verification_log from public, anon, authenticated;

-- Is the signed-in user an admin? (The site uses it only to show or hide the admin page;
-- the real check is inside each admin function.)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.admins a where a.user_id = (select auth.uid()));
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Organizers to review, newest first. p_status = null -> all.
-- Includes the account e-mail: the admin needs it to check the organization is real.
create or replace function public.admin_list_organizers(
  p_status public.verification_status default 'pending'
)
returns table (
  profile_id          uuid,
  username            text,
  display_name        text,
  email               text,
  org_name            text,
  org_type            public.org_type,
  website             text,
  verification_status public.verification_status,
  verified_at         timestamptz,
  created_at          timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return query
    select p.id, p.username, p.display_name, u.email::text, o.org_name, o.org_type, o.website,
           o.verification_status, o.verified_at, p.created_at
    from public.organizer_details o
    join public.profiles p on p.id = o.profile_id
    join auth.users u on u.id = p.id
    where p_status is null or o.verification_status = p_status
    order by p.created_at desc;
end;
$$;

revoke all on function public.admin_list_organizers(public.verification_status) from public, anon;
grant execute on function public.admin_list_organizers(public.verification_status) to authenticated;

-- Verify, reject or send back to pending one organizer.
create or replace function public.admin_set_verification(
  p_profile_id uuid,
  p_status     public.verification_status
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.verification_status;
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;

  select verification_status into v_old
  from public.organizer_details where profile_id = p_profile_id
  for update;
  if not found then
    raise exception 'no such organizer' using errcode = 'P0002';
  end if;

  update public.organizer_details
  set verification_status = p_status,
      verified_at = case when p_status = 'verified' then now() else null end
  where profile_id = p_profile_id;

  insert into private.verification_log (admin_id, profile_id, old_status, new_status)
  values ((select auth.uid()), p_profile_id, v_old, p_status);
end;
$$;

revoke all on function public.admin_set_verification(uuid, public.verification_status) from public, anon;
grant execute on function public.admin_set_verification(uuid, public.verification_status) to authenticated;

-- To make someone an admin (SQL Editor):
--   insert into private.admins (user_id)
--   select id from public.profiles where username = 'bogiboi';
