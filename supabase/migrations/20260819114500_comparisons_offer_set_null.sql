-- comparisons.recommended_offer_id, added one migration ago, went in as
-- NO ACTION and so walked straight back into the bug 20260813104819 fixed for
-- comparisons.restaurant_id. Every other telemetry foreign key is
-- ON DELETE SET NULL:
--
--   comparisons.user_id       -> user_profiles  set null
--   comparisons.restaurant_id -> restaurants    set null
--   click_outs.user_id        -> user_profiles  set null
--   click_outs.comparison_id  -> comparisons    set null
--
-- Offers are reachable by cascade: deleting a restaurant cascades to its
-- listings, and listing-scoped offers cascade from there. So under NO ACTION,
-- supabase/seed.sql's opening `delete from restaurants where notes =
-- 'qaren:fixture'` fails the moment the app has logged one comparison against
-- a seeded offer — with a foreign-key error that does not obviously mean
-- "clear your telemetry first". That is the exact failure the earlier
-- migration was written to remove, and it matters more now: recommended_offer_id
-- is written on every single comparison the offers-only app records, where
-- restaurant_id was only sometimes set.
--
-- SET NULL is also the right semantics. A comparison whose winning offer has
-- since been deleted still carries what made it worth recording: the order
-- value, the platform, the saving, and the timestamp. Null in that column
-- already means something real — "no offer won" — and "the offer is gone" is
-- close enough to it that conflating them costs nothing we were measuring,
-- whereas losing the row entirely, or being unable to reset the fixture,
-- both discard more than the deletion intended.

alter table comparisons
  drop constraint comparisons_recommended_offer_id_fkey;

alter table comparisons
  add constraint comparisons_recommended_offer_id_fkey
  foreign key (recommended_offer_id) references offers(id) on delete set null;
