-- Two gaps the comparison engine cannot work around.
--
-- 1. OFFER DISCOUNT CAPS.
--    `offers.value` is a single int, so "20% off, max 20 AED" could only ever
--    be recorded as prose in terms_text — invisible to the engine. Every
--    percent_off offer we have seen in the wild carries a cap, so without this
--    the engine systematically OVERSTATES the discount on large baskets and
--    can therefore recommend the wrong platform. Applies to subscription
--    benefits too ("50% off, max 30 AED"), which is where it surfaced.
--
-- 2. SUBSCRIPTION PRICE.
--    Upsell ("you would save X by holding Talabat Pro") is only half a claim
--    without what the programme costs. price_fils + billing_period are what
--    let the engine say whether a subscription pays for itself, rather than
--    only that an order would be cheaper.
--
-- Both additive and nullable: existing rows stay valid and mean exactly what
-- they meant before. NULL max_discount_fils = "no cap known", which is the
-- honest reading of every row that predates this migration.

alter table offers
  add column max_discount_fils int;

comment on column offers.max_discount_fils is
  'Upper bound on the discount this offer can produce, in fils. NULL = uncapped '
  'or not yet known. Engine applies it after computing the raw discount.';

alter table offers
  add constraint max_discount_non_negative check (
    max_discount_fils is null or max_discount_fils >= 0
  );

alter table subscriptions
  add column price_fils      int,
  add column billing_period  text;

comment on column subscriptions.price_fils is
  'What the programme costs per billing_period, in fils. NULL = not yet '
  'captured. Only ever populated from the published terms at source_url.';

alter table subscriptions
  add constraint subscription_price_non_negative check (
    price_fils is null or price_fils >= 0
  );

alter table subscriptions
  add constraint billing_period_known check (
    billing_period is null or billing_period in ('monthly', 'annual')
  );
