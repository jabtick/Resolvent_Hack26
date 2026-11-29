-- Pictures (logos) organizers add to their own items.
--
-- Bucket "opportunity-images": public (the feed shows them without login), at most 2 MB,
-- JPG/PNG/WebP only — no SVG, since an SVG can carry script. Every organizer writes only
-- into their own folder "<auth.uid()>/..."; opportunities.image_url stores the file's
-- public URL, and the site shows only URLs from this project's Storage (or /feed/ paths).
-- Same rules as the "avatars" bucket (20261128160000_avatars_bucket.sql).
--
-- Public bucket = anyone with the exact URL can open a file; nobody can list the bucket,
-- and names contain a timestamp. Like avatars, files are not deleted with the account yet
-- (see the open question in CLAUDE.md about delete-account and Storage).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'opportunity-images',
  'opportunity-images',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "opportunity_images_owner_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'opportunity-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "opportunity_images_owner_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'opportunity-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    -- organizers only: students have no items to put a picture on
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.account_type = 'organizer'
    )
  );

create policy "opportunity_images_owner_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'opportunity-images' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'opportunity-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "opportunity_images_owner_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'opportunity-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
