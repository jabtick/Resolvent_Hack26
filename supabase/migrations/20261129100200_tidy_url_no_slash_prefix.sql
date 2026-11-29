-- tidy_url must not turn "//host/x" into "https:////host/x" (browsers read that as
-- https://host/x, a third-party link). Values starting with "/" are left as they are, so the
-- CHECKs decide: a site path ("/feed/x.webp") is allowed only for image_url, "//..." nowhere.
create or replace function public.tidy_url(v text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when v is null or btrim(v) = '' then null
    when btrim(v) ~* '^[a-z][a-z0-9+.-]*:' or btrim(v) like '/%' then btrim(v)
    else 'https://' || btrim(v)
  end;
$$;
