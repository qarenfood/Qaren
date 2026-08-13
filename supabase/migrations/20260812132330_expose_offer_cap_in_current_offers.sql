-- current_offers was defined as `select o.*, ...`, and Postgres expands `*` at
-- VIEW CREATION TIME into the column list that existed at that moment. Adding
-- offers.max_discount_fils in the previous migration therefore did NOT make it
-- visible through the view — and the app reads offers through current_offers,
-- not through the base table. The engine would have silently seen every offer
-- as uncapped, which is exactly the bug the cap column was added to prevent.
--
-- DROP + CREATE rather than CREATE OR REPLACE: `o.*` now expands with
-- max_discount_fils appended before last_seen_at, and CREATE OR REPLACE VIEW
-- cannot insert a column into the middle of an existing view's column list.
--
-- Anything added to `offers` in future needs this view recreated too. The
-- failure mode is silent: the column simply never arrives in the app.
--
-- security_invoker = on is load-bearing. Without it RLS is evaluated as the
-- view's owner and the policies on the underlying tables are bypassed.

drop view if exists current_offers;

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
