-- Qaren — initial schema
-- Apply as: supabase/migrations/20260810120000_init_schema.sql
--
-- CORE PATTERN: entity tables + observation tables.
--   An ENTITY table holds a thing's stable identity (this restaurant, this
--   item, this restaurant-on-this-platform). It rarely changes.
--   An OBSERVATION table is APPEND-ONLY: one row per "we looked, and on
--   <captured_at> it said this". Never updated, never deleted.
--
-- Why append-only: freshness, price history, and — most importantly — an
-- audit trail. When the Week 4 correctness audit finds a wrong comparison,
-- you can see exactly what data the engine had at the time.
--
-- MONEY: all amounts are integers in FILS (1 AED = 100 fils). Never floats.
-- PERCENTAGES: integers in basis points (bps). 500 = 5.00%.

-- ---------------------------------------------------------------------------
-- 1. Reference / entity tables
-- ---------------------------------------------------------------------------

create table zones (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,                    -- 'Main Campus'
  slug        text not null unique,
  city        text not null default 'Abu Dhabi',
  -- The single address most users share. Fees are quoted relative to this.
  address     text,
  latitude    double precision,
  longitude   double precision,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table platforms (
  id                       uuid primary key default gen_random_uuid(),
  name                     text not null,       -- 'Talabat'
  slug                     text not null unique,-- 'talabat'
  -- Native deep-linking. Fill these in during Week 1 by testing
  -- Linking.canOpenURL on a real device — do not guess them.
  app_scheme               text,                -- e.g. 'talabat://'
  universal_link_template  text,
  web_url_template         text,
  logo_url                 text,
  -- Do the prices this platform displays already include 5% VAT?
  -- Affects the engine's total. Verify per platform, don't assume.
  prices_include_vat       boolean not null default true,
  sort_order               int not null default 0,
  is_active                boolean not null default true,
  created_at               timestamptz not null default now()
);

create table restaurants (
  id          uuid primary key default gen_random_uuid(),
  zone_id     uuid not null references zones(id),
  name        text not null,
  cuisine     text,
  notes       text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (zone_id, name)
);

create table items (
  id             uuid primary key default gen_random_uuid(),
  restaurant_id  uuid not null references restaurants(id) on delete cascade,
  name           text not null,                 -- your canonical display name
  description    text,
  -- THE MOST IMPORTANT COLUMN IN THIS FILE.
  -- Platforms name the same dish differently ('Chicken Shawarma Wrap' vs
  -- 'Shawarma Chicken - Wrap'). canonical_key is what makes them the same
  -- item. Format: lowercase-kebab, e.g. 'chicken-shawarma-wrap'.
  -- Retrofitting this in Week 5 is genuinely painful.
  canonical_key  text not null,
  sort_order     int not null default 0,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  unique (restaurant_id, canonical_key)
);

-- A listing is the *pairing*: this restaurant, on this platform.
-- Stable identity only. Everything that changes lives in listing_observations.
create table listings (
  id             uuid primary key default gen_random_uuid(),
  restaurant_id  uuid not null references restaurants(id) on delete cascade,
  platform_id    uuid not null references platforms(id),
  platform_url   text,                          -- deep-link / web URL to this restaurant
  created_at     timestamptz not null default now(),
  unique (restaurant_id, platform_id)
);

-- Published subscription programmes (Talabat Pro etc).
-- Modelled ONLY from publicly documented terms — see plan §1.
create table subscriptions (
  id                       uuid primary key default gen_random_uuid(),
  platform_id              uuid not null references platforms(id),
  name                     text not null,
  published_benefit_json   jsonb not null,      -- engine reads this
  source_url               text not null,       -- where the terms were published
  captured_at              timestamptz not null default now(),
  is_active                boolean not null default true
);

-- ---------------------------------------------------------------------------
-- 2. Observation tables (append-only — INSERT only, never UPDATE)
-- ---------------------------------------------------------------------------

-- Fees etc. for one restaurant on one platform, as seen at a point in time.
create table listing_observations (
  id                      uuid primary key default gen_random_uuid(),
  listing_id              uuid not null references listings(id) on delete cascade,
  is_available            boolean not null default true,   -- false = delisted
  min_order_fils          int,
  delivery_fee_fils       int,
  service_fee_bps         int,                 -- 500 = 5.00%
  small_order_fee_fils    int,
  small_order_threshold_fils int,
  captured_at             timestamptz not null default now(),
  captured_by             text,                -- 'partner', 'you' — who looked
  note                    text,
  constraint fees_non_negative check (
    coalesce(min_order_fils, 0) >= 0
    and coalesce(delivery_fee_fils, 0) >= 0
    and coalesce(small_order_fee_fils, 0) >= 0
    and coalesce(small_order_threshold_fils, 0) >= 0
  ),
  constraint service_fee_bps_sane check (
    service_fee_bps is null or (service_fee_bps between 0 and 10000)
  )
);

-- One item's price on one platform, as seen at a point in time.
create table price_observations (
  id            uuid primary key default gen_random_uuid(),
  item_id       uuid not null references items(id) on delete cascade,
  listing_id    uuid not null references listings(id) on delete cascade,
  price_fils    int,                            -- null when unavailable
  is_available  boolean not null default true,  -- false = not carried / removed
  captured_at   timestamptz not null default now(),
  captured_by   text,
  note          text,
  constraint price_non_negative check (price_fils is null or price_fils >= 0),
  constraint price_present_when_available check (
    (is_available = false) or (price_fils is not null)
  )
);

-- An offer's identity + terms. Because start/expiry are not knowable from
-- curation, an offer here is "a distinct set of terms we saw". If the terms
-- change (different value, different min spend), that is a NEW offer row.
create table offers (
  id             uuid primary key default gen_random_uuid(),
  platform_id    uuid not null references platforms(id),
  listing_id     uuid references listings(id) on delete cascade, -- null = platform-wide
  type           text not null,                 -- 'percent_off','flat_off','free_delivery','bogo'
  value          int,                           -- bps for percent_off, fils for flat_off
  min_spend_fils int,
  code           text,
  -- Terms matter as much as value. Record them, not just the headline number.
  first_order_only        boolean not null default false,
  payment_method_bound    text,                 -- e.g. 'Visa', null if none
  terms_text              text,
  terms_url               text,
  source                  text,                 -- where it was seen
  created_at              timestamptz not null default now(),
  constraint offer_type_known check (
    type in ('percent_off','flat_off','free_delivery','bogo','other')
  )
);

-- "We looked on <captured_at> and this offer was / was no longer live."
-- This is how an offer dies without ever having a known expiry date.
create table offer_observations (
  id           uuid primary key default gen_random_uuid(),
  offer_id     uuid not null references offers(id) on delete cascade,
  is_live      boolean not null default true,
  captured_at  timestamptz not null default now(),
  captured_by  text,
  note         text
);

-- ---------------------------------------------------------------------------
-- 3. Users
-- ---------------------------------------------------------------------------

create table user_profiles (
  id                   uuid primary key references auth.users(id) on delete cascade,
  zone_id              uuid references zones(id),
  -- The counterfactual baseline: which app would they have opened anyway?
  default_platform_id  uuid references platforms(id),
  push_token           text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table user_subscriptions (
  user_id          uuid not null references user_profiles(id) on delete cascade,
  subscription_id  uuid not null references subscriptions(id),
  declared_at      timestamptz not null default now(),
  primary key (user_id, subscription_id)
);

-- ---------------------------------------------------------------------------
-- 4. Events — the numbers the partnership pitch is built on
-- ---------------------------------------------------------------------------

-- Generic analytics stream. Keep it for funnel work; do NOT make the
-- counterfactual metric depend on digging through jsonb.
create table events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references user_profiles(id) on delete set null,
  session_id  text not null,
  type        text not null,   -- 'search','view_restaurant','app_detected', ...
  payload     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

-- One row per comparison the user actually saw a result for.
create table comparisons (
  id                       uuid primary key default gen_random_uuid(),
  user_id                  uuid references user_profiles(id) on delete set null,
  session_id               text not null,
  restaurant_id            uuid references restaurants(id),
  basket                   jsonb not null,   -- [{item_id, qty}]
  -- The counterfactual, captured as first-class columns. This is the pitch.
  default_platform_id      uuid references platforms(id),
  recommended_platform_id  uuid references platforms(id),
  recommended_total_fils   int,
  savings_vs_default_fils  int,
  -- Oldest captured_at across every price/fee the engine used. Drives the
  -- freshness badge and lets you exclude stale comparisons from the metrics.
  oldest_captured_at       timestamptz,
  created_at               timestamptz not null default now()
);

-- Logged BEFORE the redirect fires. Analytics must not depend on the
-- deep link succeeding.
create table click_outs (
  id             uuid primary key default gen_random_uuid(),
  comparison_id  uuid references comparisons(id) on delete set null,
  user_id        uuid references user_profiles(id) on delete set null,
  session_id     text not null,
  platform_id    uuid not null references platforms(id),
  app_installed  boolean,          -- result of Linking.canOpenURL
  used_deeplink  boolean,          -- false = fell back to web
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 5. Indexes
-- ---------------------------------------------------------------------------

create index on restaurants (zone_id) where is_active;
create index on items (restaurant_id);
create index on listings (restaurant_id);
create index on listings (platform_id);
create index on price_observations (item_id, listing_id, captured_at desc);
create index on price_observations (captured_at desc);
create index on listing_observations (listing_id, captured_at desc);
create index on offers (platform_id);
create index on offers (listing_id);
create index on offer_observations (offer_id, captured_at desc);
create index on events (created_at desc);
create index on events (type, created_at desc);
create index on comparisons (created_at desc);
create index on click_outs (platform_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 6. "Latest observation" views — what the app actually reads
-- ---------------------------------------------------------------------------
-- distinct on (...) + order by captured_at desc = the newest row per key.
-- security_invoker = on means RLS is evaluated as the *calling* user, not the
-- view's owner. Without this, views silently bypass your RLS policies.

create view current_prices with (security_invoker = on) as
select distinct on (item_id, listing_id)
  item_id, listing_id, price_fils, is_available, captured_at
from price_observations
order by item_id, listing_id, captured_at desc;

create view current_listings with (security_invoker = on) as
select distinct on (listing_id)
  listing_id, is_available, min_order_fils, delivery_fee_fils, service_fee_bps,
  small_order_fee_fils, small_order_threshold_fils, captured_at
from listing_observations
order by listing_id, captured_at desc;

create view current_offers with (security_invoker = on) as
select o.*, lo.captured_at as last_seen_at
from offers o
join lateral (
  select is_live, captured_at
  from offer_observations
  where offer_id = o.id
  order by captured_at desc
  limit 1
) lo on true
where lo.is_live;

-- ---------------------------------------------------------------------------
-- 7. Row Level Security
-- ---------------------------------------------------------------------------
-- Rule: catalogue data is world-readable, users own their own rows, and
-- NOBODY writes catalogue data through the API. Your partner enters data via
-- Supabase Studio, which uses the service_role key and bypasses RLS entirely.
-- So "no insert policy" is the correct, safest way to lock writes down.

alter table zones                 enable row level security;
alter table platforms             enable row level security;
alter table restaurants           enable row level security;
alter table items                 enable row level security;
alter table listings              enable row level security;
alter table subscriptions         enable row level security;
alter table listing_observations  enable row level security;
alter table price_observations    enable row level security;
alter table offers                enable row level security;
alter table offer_observations    enable row level security;
alter table user_profiles         enable row level security;
alter table user_subscriptions    enable row level security;
alter table events                enable row level security;
alter table comparisons           enable row level security;
alter table click_outs            enable row level security;

-- Public read on the catalogue (anon included — onboarding happens before auth)
create policy "public read" on zones                for select using (true);
create policy "public read" on platforms            for select using (true);
create policy "public read" on restaurants          for select using (true);
create policy "public read" on items                for select using (true);
create policy "public read" on listings             for select using (true);
create policy "public read" on subscriptions        for select using (true);
create policy "public read" on listing_observations for select using (true);
create policy "public read" on price_observations   for select using (true);
create policy "public read" on offers               for select using (true);
create policy "public read" on offer_observations   for select using (true);

-- Users own their profile
create policy "own profile read"   on user_profiles for select using (auth.uid() = id);
create policy "own profile write"  on user_profiles for insert with check (auth.uid() = id);
create policy "own profile update" on user_profiles for update using (auth.uid() = id);

create policy "own subs read"   on user_subscriptions for select using (auth.uid() = user_id);
create policy "own subs write"  on user_subscriptions for insert with check (auth.uid() = user_id);
create policy "own subs delete" on user_subscriptions for delete using (auth.uid() = user_id);

-- Telemetry: insert-only. Clients write, clients cannot read back.
-- user_id must be either the caller or null (anonymous pre-auth sessions).
create policy "insert own events" on events
  for insert with check (user_id is null or auth.uid() = user_id);
create policy "insert own comparisons" on comparisons
  for insert with check (user_id is null or auth.uid() = user_id);
create policy "insert own clickouts" on click_outs
  for insert with check (user_id is null or auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 8. Seed
-- ---------------------------------------------------------------------------

insert into zones (name, slug, city) values ('Campus', 'campus', 'Abu Dhabi');

-- app_scheme / link templates deliberately left NULL. Fill them in Week 1 by
-- testing Linking.canOpenURL against real installed apps on a real device.
insert into platforms (name, slug, sort_order) values
  ('Talabat',     'talabat',     1),
  ('Keeta',       'keeta',       2),
  ('Deliveroo',   'deliveroo',   3),
  ('Noon Food',   'noon-food',   4),
  ('Careem Food', 'careem-food', 5),
  ('Smiles',      'smiles',      6);
