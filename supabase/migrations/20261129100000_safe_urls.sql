-- Links typed by organizers are shown as <a href>: allow only http(s) (owner: Bogi, security).
-- A link like "javascript:..." or "data:..." would run code in the visitor's browser.
--
-- * A BEFORE trigger tidies the value: trims it, turns "" into null, and adds "https://" when
--   the person typed only a domain ("www.klub.bg"), so the forms keep working as before.
-- * A CHECK then refuses anything that still isn't http:// or https:// (any other scheme).

create or replace function public.tidy_url(v text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when v is null or btrim(v) = '' then null
    -- already has a scheme (http:, https:, javascript:, data:, mailto: ...): leave it to the CHECK
    when btrim(v) ~* '^[a-z][a-z0-9+.-]*:' then btrim(v)
    else 'https://' || btrim(v)
  end;
$$;

create or replace function public.tidy_opportunity_urls()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.external_url := public.tidy_url(new.external_url);
  new.image_url := public.tidy_url(new.image_url);
  return new;
end;
$$;

create or replace function public.tidy_organizer_website()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.website := public.tidy_url(new.website);
  return new;
end;
$$;

revoke all on function public.tidy_opportunity_urls() from public, anon, authenticated;
revoke all on function public.tidy_organizer_website() from public, anon, authenticated;

drop trigger if exists tidy_urls on public.opportunities;
create trigger tidy_urls
  before insert or update of external_url, image_url on public.opportunities
  for each row execute function public.tidy_opportunity_urls();

drop trigger if exists tidy_website on public.organizer_details;
create trigger tidy_website
  before insert or update of website on public.organizer_details
  for each row execute function public.tidy_organizer_website();

alter table public.opportunities
  add constraint opportunities_external_url_http check (external_url is null or external_url ~* '^https?://'),
  add constraint opportunities_image_url_http    check (image_url is null or image_url ~* '^https?://'),
  add constraint opportunities_source_url_http   check (source_url is null or source_url ~* '^https?://');

alter table public.organizer_details
  add constraint organizer_details_website_http check (website is null or website ~* '^https?://');
