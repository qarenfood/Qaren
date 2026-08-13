-- Qaren development fixture: ONE restaurant priced across THREE platforms.
--
-- WHAT THIS IS
--   Fixture data, not catalogue data, and not a backup.
--
--   Real catalogue content — the restaurants and prices users actually see — is
--   curated in Supabase Studio by a person and lives only in the database. That
--   is deliberate: init_schema.sql gives the catalogue tables no insert policies
--   on purpose (§7). Nothing in this file will ever run against production.
--
--   This file exists so a DEVELOPMENT database can be rebuilt to a known state.
--   It is a dependency of the integration suite, not decoration:
--   mobile/src/lib/queries/build-candidates.integration.test.ts looks this
--   restaurant up by name, its items by canonical_key, and asserts the totals
--   they produce. Without this data `npm run test:integration` cannot run, and
--   that suite is the only thing verifying the engine and the database agree.
--
--   Supabase's own automated backups cover "something went wrong". A seed script
--   never could — it would drift from curated content the moment anyone edits it.
--
-- HOW TO RUN IT
--   By hand, in the Studio SQL editor.
--
--   `npx supabase db push` does NOT run this file — that command applies
--   migrations only. supabase/config.toml wires this path into `db reset`, but
--   that is a LOCAL-stack command and this project has no local stack (it needs
--   Docker). So: copy, paste, run.
--
-- RE-RUNNING IS SAFE AND IS THE POINT
--   The script deletes its own fixture first, then rebuilds it, so running it
--   twice leaves exactly one copy rather than duplicating the append-only
--   observation rows.
--
--   The delete is keyed on `notes = 'qaren:fixture'`, NOT on the restaurant
--   name. That is the safety property: this script can only ever delete rows it
--   created. If a genuine "Al Mallah" is ever curated for real, it has no marker
--   and is untouchable from here.
--
-- ONE-TIME ADOPTION
--   Fixture data created before this file existed carries no marker, so the
--   delete above will not match it and the first insert then fails on
--   `restaurants_zone_id_name_key`. That is the marker refusing to touch a row
--   it did not create — working as intended, not a bug. Adopt the old row once:
--
--     update restaurants set notes = 'qaren:fixture'
--     where name = 'Al Mallah' and notes is null;
--
--   Never widen the delete to match on name instead. The whole safety property
--   is that this script cannot reach rows it did not create.
--
-- WHAT IT DOES NOT TOUCH
--   `zones` and `platforms` are reference data owned by
--   20260810120000_init_schema.sql §8. They are referenced by slug and never
--   written to.

begin;

-- ---------------------------------------------------------------------------
-- 0. Reset
-- ---------------------------------------------------------------------------
-- Cascades (verified against information_schema) reach items, listings,
-- listing_observations, price_observations, offers and offer_observations.
--
-- comparisons.restaurant_id is ON DELETE SET NULL as of migration
-- 20260813104819 — before that it was NO ACTION and this delete would have
-- started failing the moment the app logged its first comparison.
delete from restaurants where notes = 'qaren:fixture';

-- ---------------------------------------------------------------------------
-- 1. Restaurant
-- ---------------------------------------------------------------------------
insert into restaurants (zone_id, name, cuisine, notes)
select id, 'Al Mallah', 'Lebanese', 'qaren:fixture'
from zones
where slug = 'campus';

-- ---------------------------------------------------------------------------
-- 2. Items
-- ---------------------------------------------------------------------------
-- canonical_key is what makes the same dish equal across platforms, and these
-- exact keys are a contract with the integration test.
insert into items (restaurant_id, name, canonical_key, sort_order)
select r.id, v.name, v.canonical_key, v.sort_order
from restaurants r
cross join (values
  ('Chicken Shawarma Wrap', 'chicken-shawarma-wrap', 1),
  ('Beef Shawarma Wrap',    'beef-shawarma-wrap',    2),
  ('Falafel Wrap',          'falafel-wrap',          3),
  ('Hummus',                'hummus-regular',        4),
  ('Cocktail Juice',        'fresh-juice-cocktail',  5)
) as v(name, canonical_key, sort_order)
where r.notes = 'qaren:fixture';

-- ---------------------------------------------------------------------------
-- 3. Listings — the restaurant × platform pairing
-- ---------------------------------------------------------------------------
insert into listings (restaurant_id, platform_id)
select r.id, p.id
from restaurants r
cross join platforms p
where r.notes = 'qaren:fixture'
  and p.slug in ('talabat', 'keeta', 'deliveroo');

-- ---------------------------------------------------------------------------
-- 4. Listing observations — the fees
-- ---------------------------------------------------------------------------
-- Fees are deliberately DIFFERENT per platform. Identical fees would let every
-- basket tie and the comparison would have nothing to discriminate on.
insert into listing_observations (
  listing_id, min_order_fils, delivery_fee_fils, service_fee_bps,
  small_order_fee_fils, small_order_threshold_fils, captured_by
)
select l.id, v.min_order, v.delivery, v.svc_bps, v.small_fee, v.small_threshold, 'seed'
from listings l
join platforms   p on p.id = l.platform_id
join restaurants r on r.id = l.restaurant_id
join (values
  --  slug         min_order  delivery  svc_bps  small_fee  small_threshold
  ('talabat',        2000,      1050,     500,      500,        3000),
  ('keeta',          1500,       700,       0,      600,        2500),
  ('deliveroo',      2500,      1300,     700,      400,        3500)
) as v(slug, min_order, delivery, svc_bps, small_fee, small_threshold)
  on v.slug = p.slug
where r.notes = 'qaren:fixture';

-- ---------------------------------------------------------------------------
-- 5. Price observations — 5 items × 3 platforms = 15 rows
-- ---------------------------------------------------------------------------
-- Prices vary so no single platform wins every item: the cheapest basket
-- genuinely depends on what you order plus the fees above. Keeta has the
-- cheapest chicken shawarma and still loses some baskets.
--
-- NOTE the deliberate null: Cocktail Juice is NOT carried on Deliveroo.
-- is_available is derived as (price_fils is not null), which satisfies the
-- price_present_when_available check in init_schema.sql. This one row is what
-- exercises the whole item-not-carried path, through the view, the adapter and
-- the engine.
insert into price_observations (item_id, listing_id, price_fils, is_available, captured_by)
select i.id, l.id, v.price_fils, (v.price_fils is not null), 'seed'
from items i
join restaurants r on r.id = i.restaurant_id
join listings    l on l.restaurant_id = r.id
join platforms   p on p.id = l.platform_id
join (values
  --  canonical_key            platform      price_fils
  ('chicken-shawarma-wrap', 'talabat',      1500::int),
  ('chicken-shawarma-wrap', 'keeta',        1400),
  ('chicken-shawarma-wrap', 'deliveroo',    1600),

  ('beef-shawarma-wrap',    'talabat',      1800),
  ('beef-shawarma-wrap',    'keeta',        1750),
  ('beef-shawarma-wrap',    'deliveroo',    1900),

  ('falafel-wrap',          'talabat',      1200),
  ('falafel-wrap',          'keeta',        1250),
  ('falafel-wrap',          'deliveroo',    1150),

  ('hummus-regular',        'talabat',      1400),
  ('hummus-regular',        'keeta',        1300),
  ('hummus-regular',        'deliveroo',    1450),

  ('fresh-juice-cocktail',  'talabat',      2200),
  ('fresh-juice-cocktail',  'keeta',        2100),
  ('fresh-juice-cocktail',  'deliveroo',    null)     -- not carried
) as v(canonical_key, slug, price_fils)
  on v.canonical_key = i.canonical_key and v.slug = p.slug
where r.notes = 'qaren:fixture';

-- ---------------------------------------------------------------------------
-- 6. Offers
-- ---------------------------------------------------------------------------
-- Terms are identity: if a value or minimum spend changes, that is a NEW offers
-- row, never an update to this one.

-- 6a. Talabat: 20% off (value is BPS for percent_off), min spend 50 AED,
--     capped at 20 AED. The cap is the whole reason offers.max_discount_fils
--     exists — without it the engine reads every percentage offer as uncapped
--     and overstates the discount on large baskets.
insert into offers (
  platform_id, listing_id, type, value, min_spend_fils, max_discount_fils,
  first_order_only, terms_text, source
)
select p.id, l.id, 'percent_off', 2000, 5000, 2000,
       false, '20% off orders over 50 AED. Max discount 20 AED.', 'seed'
from listings l
join platforms   p on p.id = l.platform_id
join restaurants r on r.id = l.restaurant_id
where p.slug = 'talabat' and r.notes = 'qaren:fixture';

-- 6b. Deliveroo: free delivery, first order only (value is null for this type).
insert into offers (
  platform_id, listing_id, type, value, min_spend_fils, max_discount_fils,
  first_order_only, terms_text, source
)
select p.id, l.id, 'free_delivery', null, 4000, null,
       true, 'Free delivery on your first order over 40 AED.', 'seed'
from listings l
join platforms   p on p.id = l.platform_id
join restaurants r on r.id = l.restaurant_id
where p.slug = 'deliveroo' and r.notes = 'qaren:fixture';

-- ---------------------------------------------------------------------------
-- 7. Offer observations — NOT OPTIONAL
-- ---------------------------------------------------------------------------
-- current_offers is a lateral join onto the NEWEST observation, filtered by
-- `where lo.is_live`. An offer with zero observation rows does not appear in
-- the view at all — it looks like it silently vanished.
insert into offer_observations (offer_id, is_live, captured_by)
select o.id, true, 'seed'
from offers o
join listings    l on l.id = o.listing_id
join restaurants r on r.id = l.restaurant_id
where r.notes = 'qaren:fixture';

commit;

-- ---------------------------------------------------------------------------
-- Verification — run after the transaction commits.
-- ---------------------------------------------------------------------------
-- Expect exactly: 1 / 5 / 3 / 3 / 15 / 2 / 2, on the first run and on every
-- run after it. Different numbers on a second run mean the reset above failed.
--
-- The real check is `npm run test:integration` from mobile/, which asserts the
-- totals this data produces (Keeta 4800, Talabat 5670, Deliveroo 6276). The
-- seed is verified by the suite it enables.
select 'restaurants' as t, count(*) from restaurants where notes = 'qaren:fixture'
union all select 'items',                count(*) from items
union all select 'listings',             count(*) from listings
union all select 'listing_observations', count(*) from listing_observations
union all select 'price_observations',   count(*) from price_observations
union all select 'offers',               count(*) from offers
union all select 'offer_observations',   count(*) from offer_observations;
