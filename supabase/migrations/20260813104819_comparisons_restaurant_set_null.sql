-- comparisons.restaurant_id was the only telemetry foreign key left as
-- NO ACTION. Its siblings are all ON DELETE SET NULL:
--
--   comparisons.user_id       -> user_profiles  set null
--   click_outs.user_id        -> user_profiles  set null
--   click_outs.comparison_id  -> comparisons    set null
--
-- so this reads as an oversight rather than a decision.
--
-- Semantically SET NULL is right: a comparison whose restaurant was deleted
-- still carries everything that made it worth recording — the basket, the
-- platforms, the recommendation and the savings. Losing the whole row, or
-- being unable to delete the restaurant at all, both discard more than the
-- deletion intended. The column is already nullable.
--
-- Practically it unblocks the dev fixture in supabase/seed.sql, which resets
-- by deleting its restaurant and letting the cascade clean up. Under NO ACTION
-- that delete works only while `comparisons` is empty; the first comparison
-- the app logs against the fixture would fail it with a foreign-key error that
-- does not obviously mean "clear your telemetry first".

alter table comparisons
  drop constraint comparisons_restaurant_id_fkey;

alter table comparisons
  add constraint comparisons_restaurant_id_fkey
  foreign key (restaurant_id) references restaurants(id) on delete set null;
