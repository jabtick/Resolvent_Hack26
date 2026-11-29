-- Feed cards with a logo, and items pinned to the top of the feed.
--
-- * image_url (already existed, organizers may set it): the logo shown as the card
--   background. The site only shows site paths ("/feed/x.webp") and files in this
--   project's Storage; any other URL is ignored, so a card can't load a third-party
--   tracker.
-- * image_backdrop (new, organizers may set it): 'light' for dark logos, 'dark' for
--   light/neon ones.
-- * featured_rank (new): 1, 2, 3... pins the item to the top of the feed in that order;
--   null = not pinned. NOT in the column grants below, so only SQL (Dashboard -> SQL
--   Editor) or the server can set it — an organizer can't pin their own item.

alter table public.opportunities
  add column if not exists image_backdrop text not null default 'light'
    check (image_backdrop in ('light', 'dark')),
  add column if not exists featured_rank smallint
    check (featured_rank > 0);

create index if not exists opportunities_featured_idx
  on public.opportunities (featured_rank)
  where featured_rank is not null;

grant insert (image_backdrop) on public.opportunities to authenticated;
grant update (image_backdrop) on public.opportunities to authenticated;

comment on column public.opportunities.image_url is
  'Logo for the feed card: a site path (/feed/x.webp) or a public file in this project''s Storage. Other URLs are not shown.';
comment on column public.opportunities.image_backdrop is
  'Card background behind the logo: light (for dark logos) or dark (for light/neon logos).';
comment on column public.opportunities.featured_rank is
  'Pinned to the top of the feed in this order (1 first). Null = not pinned. Set only by SQL/server.';

-- The current picks (the logo files are in web/public/feed/). Rows that don't exist
-- (e.g. a fresh local database) are simply not updated.
update public.opportunities
   set image_url = '/feed/liberhack.webp', image_backdrop = 'dark', featured_rank = 1
 where id = '8d18a3ad-505d-4177-b069-e8b389e88f6d';  -- LiberHack Edition 2

update public.opportunities
   set image_url = '/feed/insait.svg', image_backdrop = 'light', featured_rank = 2
 where id = '1b74e7b0-1390-4221-84f3-eb74135fb426';  -- EXPLORER на INSAIT

update public.opportunities
   set image_url = '/feed/codeburgas.webp', image_backdrop = 'light', featured_rank = 3
 where id = 'cbcac2ec-f627-4cb7-b711-d60af1799d74';  -- CODE@BURGAS 2027

-- Change the picks later (example):
--   update public.opportunities set featured_rank = null where featured_rank is not null;
--   update public.opportunities set featured_rank = 1 where id = '<uuid>';
