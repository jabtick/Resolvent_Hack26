-- Notifications (the bell) and following organizers (owner: Bogi).
--
-- * follows: a user follows an organizer. Owner only; organizers see how many follow them
--   only through follower_count().
-- * notifications: written ONLY by the triggers below (security definer), never by clients.
--   A user reads their own and may only set read_at.
--   - kind 'badge': a badge was awarded to you.
--   - kind 'new_opportunity': an organizer you follow published something.
-- * Both tables go with the account (on delete cascade).

create type public.notification_kind as enum ('badge', 'new_opportunity');

create table public.follows (
  follower_id  uuid not null references public.profiles (id) on delete cascade,
  organizer_id uuid not null references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, organizer_id),
  check (follower_id <> organizer_id)
);
create index follows_organizer_idx on public.follows (organizer_id);

create table public.notifications (
  id         bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  kind       public.notification_kind not null,
  title      text not null check (char_length(title) between 1 and 300),
  -- Site path to open, e.g. /achievements or /opp/<id>. Always starts with "/".
  link       text check (link like '/%'),
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_profile_idx on public.notifications (profile_id, created_at desc);

revoke all on public.follows, public.notifications from anon, authenticated;
grant select, insert, delete on public.follows to authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

alter table public.follows       enable row level security;
alter table public.notifications enable row level security;

-- Only organizers can be followed.
create policy follows_own on public.follows
  for all to authenticated
  using (follower_id = (select auth.uid()))
  with check (
    follower_id = (select auth.uid())
    and exists (select 1 from public.profiles p
                where p.id = organizer_id and p.account_type = 'organizer')
  );

create policy notifications_select_own on public.notifications
  for select to authenticated using (profile_id = (select auth.uid()));
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));

-- How many people follow an organizer (public number, no names).
create or replace function public.follower_count(p_organizer uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) from public.follows where organizer_id = p_organizer;
$$;
revoke all on function public.follower_count(uuid) from public;
grant execute on function public.follower_count(uuid) to anon, authenticated;

-- Badge awarded -> tell the student.
create or replace function public.notify_badge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (profile_id, kind, title, link)
  values (
    new.profile_id, 'badge',
    left(case when new.place between 1 and 3
              then 'Нова значка: ' || new.place || '-во място — ' || new.event_title
              else 'Нова значка за участие — ' || new.event_title end, 300),
    '/achievements');
  return new;
end;
$$;
revoke all on function public.notify_badge() from public, anon, authenticated;

create trigger notify_badge_on_insert
  after insert on public.badges
  for each row execute function public.notify_badge();

-- An organizer's item becomes published -> tell their followers (once per item).
create or replace function public.notify_followers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org text;
begin
  if new.organizer_id is null or new.status <> 'published' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'published' then
    return new;
  end if;
  select org_name into v_org from public.organizer_details where profile_id = new.organizer_id;
  insert into public.notifications (profile_id, kind, title, link)
  select f.follower_id, 'new_opportunity',
         left(coalesce(v_org, 'Организатор') || ' публикува: ' || new.title, 300),
         '/opp/' || new.id
  from public.follows f
  where f.organizer_id = new.organizer_id;
  return new;
end;
$$;
revoke all on function public.notify_followers() from public, anon, authenticated;

create trigger notify_followers_on_publish
  after insert or update of status on public.opportunities
  for each row execute function public.notify_followers();
