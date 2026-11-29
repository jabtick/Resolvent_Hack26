-- image_url may also be a path on this site ("/feed/x.webp", the logos in web/public/feed),
-- as used by the featured cards. Still refused: other schemes (javascript:, data:) and
-- protocol-relative "//host/..." links. Runs before 20261129100100_featured_opportunities.

create or replace function public.tidy_opportunity_urls()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.external_url := public.tidy_url(new.external_url);
  -- keep site paths as they are; tidy everything else like other links
  if new.image_url is null or btrim(new.image_url) !~ '^/[^/]' then
    new.image_url := public.tidy_url(new.image_url);
  else
    new.image_url := btrim(new.image_url);
  end if;
  return new;
end;
$$;

alter table public.opportunities drop constraint if exists opportunities_image_url_http;
alter table public.opportunities
  add constraint opportunities_image_url_http
  check (image_url is null or image_url ~* '^https?://' or image_url ~ '^/[^/]');
