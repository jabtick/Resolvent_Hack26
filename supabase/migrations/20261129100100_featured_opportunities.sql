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

-- Logos for other items (not pinned). Same files, from each organizer's own site.
update public.opportunities o
   set image_url = '/feed/' || v.file, image_backdrop = v.backdrop
  from (values
    ('91neg.webp', 'light', '1d7b7f89-2a45-42bc-9f14-8e26a8378553'::uuid),  -- XXVI Национален есенен турнир по информатика „Джон Атан
    ('aubg.svg', 'light', '5a16a20e-f976-4b7d-827e-56ccf1df0d2d'::uuid),  -- Стипендии за бакалаври в Американския университет в Бъл
    ('ceoi.svg', 'light', '852c9709-cd42-4ef9-a5e8-c3a597669099'::uuid),  -- Централноевропейска олимпиада по информатика CEOI
    ('dbu.webp', 'light', '884a66b9-5bc5-4261-9ed4-92e77fce871f'::uuid),  -- Стипендия DBU CEE Fellowship за млади специалисти по ок
    ('egoi.webp', 'light', '3b745c54-f859-4c1c-9029-393cf83e299e'::uuid),  -- Европейска олимпиада по информатика за момичета EGOI
    ('ejoi.webp', 'light', 'bbb4bdb7-138e-4f9a-84a7-845703984d6b'::uuid),  -- Европейска младежка олимпиада по информатика EJOI
    ('electrohold.svg', 'light', '59528787-58d2-4df9-829c-61b6ce8a2a0b'::uuid),  -- „Енергия за бъдещето“ – стипендии от Електрохолд за уче
    ('electrohold.svg', 'light', 'c4bc7124-6f87-4731-ad19-5a0e5eee36b6'::uuid),  -- Стипендиантска програма M.O.V.E. на Електрохолд за студ
    ('evrika.webp', 'light', '7a300917-6ee2-4f3b-8a99-faa1d7efc7eb'::uuid),  -- XXIX Национален конкурс „Космосът — настояще и бъдеще н
    ('fll.webp', 'light', '717bebf7-6980-4ea6-9654-18285dd04e12'::uuid),  -- FIRST LEGO League Challenge – сезон BIOGLOW (Биосвят) 2
    ('fulbright.webp', 'dark', '1447d353-6986-406a-8d9c-7b4e6f62f1a1'::uuid),  -- Opportunity Funds – Bulgaria 2027: стипендии до $5000 з
    ('fulbright.webp', 'dark', '3c749a29-e806-4a26-bb85-ff2c465000f8'::uuid),  -- Стипендии „Фулбрайт“ за изследователска дейност на докт
    ('info1cup.webp', 'dark', 'edc3de27-61b4-400d-98a7-2cbaa8dd8eb9'::uuid),  -- infO(1)Cup
    ('ioi.svg', 'dark', 'c9d0c05d-7834-4509-9625-fe918bb0169c'::uuid),  -- Международна олимпиада по информатика IOI
    ('jetbrains.svg', 'light', '52a416a0-3890-4020-abd9-f6095e73d8bc'::uuid),  -- Algorithm and Code Training School (ACTS) 2027.1, Пафос
    ('karoll.webp', 'light', '64745df2-4ca3-49dc-9490-31b657a5d792'::uuid),  -- Създай въздействие: 1 500 евро награда за прототип (ТУ 
    ('karoll.webp', 'light', 'b283d63c-ccbe-44d9-a5e7-c803d8d97f5b'::uuid)   -- Годишна докторантска стипендия 5 000 евро на фондация „
  ) as v (file, backdrop, id)
 where o.id = v.id;

-- Change the picks later (example):
--   update public.opportunities set featured_rank = null where featured_rank is not null;
--   update public.opportunities set featured_rank = 1 where id = '<uuid>';
