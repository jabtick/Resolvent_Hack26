-- follows: "only organizers can be followed" must look at organizer_details (readable by
-- everyone), not profiles (owner-only under RLS, so the check always failed).
drop policy if exists follows_own on public.follows;
create policy follows_own on public.follows
  for all to authenticated
  using (follower_id = (select auth.uid()))
  with check (
    follower_id = (select auth.uid())
    and exists (select 1 from public.organizer_details o where o.profile_id = organizer_id)
  );
