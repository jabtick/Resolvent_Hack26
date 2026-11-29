-- Logos for 17 more feed items (not pinned). The files are in web/public/feed/, taken from
-- each organizer's own site. These lines were first added to
-- 20261129100100_featured_opportunities.sql after it had already been applied, so they never
-- ran; a migration runs only once. Safe to run again (it only sets the same values).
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
