-- Reshape the schema for the offers-only product.
--
-- Qaren no longer compares baskets of menu items across platforms; it compares
-- the offers live on each platform against a rough order value the user types
-- in. Three consequences, in order of how badly they bite:
--
--   1. comparisons.basket is NOT NULL, so the new app cannot write a single
--      telemetry row. That is a hard blocker, not a tidy-up.
--   2. bogo/other offers become displayable for the first time (the basket
--      engine could only compute percent_off/flat_off/free_delivery, so the
--      rest were invisible) — and they have no headline to render.
--   3. Nothing records a published expiry, so an offer that ended last week
--      keeps showing until someone re-observes it as dead.
--
-- Nothing is dropped here. items / price_observations / current_prices stay
-- exactly as they are, with their data; they are deprecated in CLAUDE.md, and
-- removing them is a separate decision made once we are sure the pivot holds.

-- ---------------------------------------------------------------------------
-- 1. offers — the product's primary table
-- ---------------------------------------------------------------------------

alter table offers add column title text;
alter table offers add column ends_at timestamptz;

comment on column offers.title is
  'Short headline for the offer card, e.g. "20% off" or "Buy one get one free". '
  'Derivable from type+value for percent_off/flat_off/free_delivery, so leave it '
  'null for those and let the app format it. For bogo and other there is nothing '
  'to derive from — those rows render blank without a title, which is the whole '
  'reason this column exists.';

comment on column offers.ends_at is
  'Published end of the offer, when the platform states one. Null means no '
  'published expiry, which is the common case and is NOT the same as "runs '
  'forever". This is a CLAIM by the platform, and is deliberately separate from '
  'offer_observations.is_live, which is what we OBSERVED. An offer can expire on '
  'paper while still being served, and can vanish long before its printed date. '
  'Both signals are real; neither replaces the other. Because terms are identity, '
  'a platform extending an offer is a new offers row, not an update to this one.';

-- ---------------------------------------------------------------------------
-- 2. current_offers — recreated, and this time without the *
-- ---------------------------------------------------------------------------
-- Adding columns to offers means this view MUST be recreated: `select o.*`
-- expands at creation time, so max_discount_fils was silently invisible until
-- 20260812132330 fixed it, and title/ends_at would go the same way.
--
-- So the * is gone. An explicit column list does not make the view
-- self-updating — a future offers column still needs this view recreated — but
-- it makes the maintenance obligation visible in the source instead of hiding
-- it behind a wildcard that reads as "everything". The list below IS the
-- contract with the app.
--
-- Also new: expired offers are filtered out. is_live alone was sufficient when
-- offers were a discount input; now that offers ARE the content, showing one
-- that expired three days ago is showing the user something false. An offer
-- must be both still-observed-live and not-past-its-published-end to surface.
-- Rows with a null ends_at are unaffected, which today is all of them.
--
-- security_invoker = on is load-bearing. Without it RLS is evaluated as the
-- view's owner and the policies on the underlying tables are bypassed.

drop view if exists current_offers;

create view current_offers with (security_invoker = on) as
select
  o.id,
  o.platform_id,
  o.listing_id,
  o.type,
  o.title,
  o.value,
  o.min_spend_fils,
  o.max_discount_fils,
  o.code,
  o.first_order_only,
  o.payment_method_bound,
  o.terms_text,
  o.terms_url,
  o.ends_at,
  o.source,
  o.created_at,
  lo.captured_at as last_seen_at
from offers o
join lateral (
  select is_live, captured_at
  from offer_observations
  where offer_id = o.id
  order by captured_at desc
  limit 1
) lo on true
where lo.is_live
  and (o.ends_at is null or o.ends_at > now());

-- ---------------------------------------------------------------------------
-- 3. comparisons — the counterfactual, restated in offer terms
-- ---------------------------------------------------------------------------
-- basket was NOT NULL because every comparison used to start with one. There
-- is no basket now, so the constraint is dropped rather than the column: the
-- rows already written are still readable history, and jsonb costs nothing
-- while empty. New rows leave it null.

alter table comparisons alter column basket drop not null;

-- What the user actually told us, and what they actually got. Without
-- order_value_fils the rest of the row cannot be interpreted at all — "we
-- recommended Talabat, saving 1200 fils" means something completely different
-- on a 30 AED order than on a 300 AED one.
alter table comparisons add column order_value_fils int;
alter table comparisons add column recommended_offer_id uuid references offers(id);

alter table comparisons add constraint order_value_non_negative
  check (order_value_fils is null or order_value_fils >= 0);

comment on column comparisons.order_value_fils is
  'The approximate order value the user entered, in fils. The input the entire '
  'comparison hinges on — every saving figure in the row is relative to it.';

comment on column comparisons.recommended_offer_id is
  'Which specific offer won, not just which platform. Offers are immutable '
  'once written (changed terms are a new row), so this stays truthful forever, '
  'and it is how we tell "this offer converts" from "this platform converts". '
  'Null is a real answer: no platform had a live offer applying at that value.';

comment on column comparisons.basket is
  'DEPRECATED (basket model). Null on every row written by the offers-only app. '
  'Retained so pre-pivot rows stay readable; do not write to it.';

comment on column comparisons.recommended_total_fils is
  'DEPRECATED (basket model). The offers-only app records order_value_fils and '
  'savings_vs_default_fils instead; there is no basket to total.';

-- Offer-level conversion reporting joins click_outs -> comparisons on the
-- recommended offer; without this it is a seq scan over every comparison ever.
create index on comparisons (recommended_offer_id);
