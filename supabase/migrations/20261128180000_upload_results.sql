-- Organizers upload results (from Excel, parsed in the browser) -> badges (owner: Bogi, security).
--
-- * upload_results(opportunity, rows): only the organizer of that opportunity, only when the
--   organization is verified and the opportunity is published. Replaces the earlier upload for
--   that opportunity, so mistakes can be fixed by uploading again.
-- * A row is matched to a student by the account e-mail, and only when that e-mail is
--   confirmed. Matched rows get a badge at once (place 1-3, otherwise participation).
-- * A row with no account yet waits: when that person creates a student profile later,
--   the trigger at the bottom gives them the badge.
-- * Badges and results are still never written by clients directly (see migration badges).

create or replace function public.upload_results(p_opportunity_id uuid, p_rows jsonb)
returns table (total integer, matched integer, badges integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_opp     public.opportunities%rowtype;
  v_org     text;
  v_n       integer;
  v_matched integer;
  v_badges  integer;
begin
  select * into v_opp from public.opportunities where id = p_opportunity_id;
  if not found or v_opp.organizer_id is distinct from (select auth.uid()) then
    raise exception 'only the organizer of this opportunity can upload results' using errcode = '42501';
  end if;
  select o.org_name into v_org
  from public.organizer_details o
  where o.profile_id = v_opp.organizer_id and o.verification_status = 'verified';
  if v_org is null then
    raise exception 'organization is not verified' using errcode = '42501';
  end if;
  if v_opp.status <> 'published' then
    raise exception 'opportunity is not published' using errcode = '22023';
  end if;

  if jsonb_typeof(p_rows) <> 'array' then
    raise exception 'rows must be a list' using errcode = '22023';
  end if;
  v_n := jsonb_array_length(p_rows);
  if v_n = 0 or v_n > 2000 then
    raise exception 'between 1 and 2000 rows' using errcode = '22023';
  end if;

  -- Replace the previous upload for this opportunity (badges from it go too).
  delete from public.badges where opportunity_id = p_opportunity_id and result_id is not null;
  delete from public.event_results where opportunity_id = p_opportunity_id;

  -- The table's own checks validate each row (name length, lowercase e-mail, rank >= 1);
  -- a bad row makes the whole upload fail, so nothing is half-saved.
  insert into public.event_results (opportunity_id, rank, full_name, email, profile_id)
  select
    p_opportunity_id,
    nullif(r->>'rank', '')::smallint,
    btrim(r->>'full_name'),
    nullif(lower(btrim(r->>'email')), ''),
    (select u.id
       from auth.users u
       join public.profiles p on p.id = u.id and p.account_type = 'student'
      where lower(u.email) = lower(btrim(r->>'email'))
        and u.email_confirmed_at is not null
      limit 1)
  from jsonb_array_elements(p_rows) r;

  select count(*) into v_matched
  from public.event_results where opportunity_id = p_opportunity_id and profile_id is not null;

  insert into public.badges (profile_id, opportunity_id, result_id, place, event_title, org_name, event_date)
  select er.profile_id, p_opportunity_id, er.id,
         case when er.rank between 1 and 3 then er.rank end,
         left(v_opp.title, 200), left(v_org, 120),
         coalesce(v_opp.ends_at, v_opp.starts_at, v_opp.deadline_at, now())::date
  from public.event_results er
  where er.opportunity_id = p_opportunity_id and er.profile_id is not null
  on conflict (profile_id, opportunity_id) do nothing;
  get diagnostics v_badges = row_count;

  return query select v_n, v_matched, v_badges;
end;
$$;

revoke all on function public.upload_results(uuid, jsonb) from public, anon;
grant execute on function public.upload_results(uuid, jsonb) to authenticated;

-- A student who registers after the results were uploaded gets their waiting badges.
create or replace function public.claim_waiting_badges()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  select lower(u.email) into v_email
  from auth.users u where u.id = new.profile_id and u.email_confirmed_at is not null;
  if v_email is null then
    return new;
  end if;

  update public.event_results set profile_id = new.profile_id
  where profile_id is null and email = v_email;

  insert into public.badges (profile_id, opportunity_id, result_id, place, event_title, org_name, event_date)
  select er.profile_id, er.opportunity_id, er.id,
         case when er.rank between 1 and 3 then er.rank end,
         left(o.title, 200), left(od.org_name, 120),
         coalesce(o.ends_at, o.starts_at, o.deadline_at, now())::date
  from public.event_results er
  join public.opportunities o on o.id = er.opportunity_id
  join public.organizer_details od on od.profile_id = o.organizer_id
  where er.profile_id = new.profile_id
  on conflict (profile_id, opportunity_id) do nothing;

  return new;
end;
$$;

revoke all on function public.claim_waiting_badges() from public, anon, authenticated;

drop trigger if exists claim_waiting_badges_on_student on public.student_details;
create trigger claim_waiting_badges_on_student
  after insert on public.student_details
  for each row execute function public.claim_waiting_badges();
