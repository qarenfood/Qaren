---
name: supabase-migration
description: Use when changing the Qaren Postgres schema — creating a migration, running db push, regenerating database.types.ts, or adding a column to `offers` (which does NOT reach the app on its own). Covers the migration loop, the current_offers view trap, and the checks to run afterwards.
---

# Supabase migrations in Qaren

Schema lives entirely in `supabase/migrations/`. That directory is the only reproducible
record of the database, so every schema change is a file in it — no exceptions, and never
the Studio UI.

## The loop

Four steps, from the repo root unless stated:

```bash
npx supabase migration new <name>
```

Edit the generated file in `supabase/migrations/`. Then:

```bash
npx supabase db push
```

Then, and only after `db push` has actually succeeded, from `mobile/`:

```bash
npm run types
```

Then verify the regenerated file compiles before doing anything else:

```bash
npm run typecheck
```

### Never chain `npm run types` after a command that can fail

The script is `npx supabase gen types typescript --linked > mobile/src/lib/database.types.ts`.
It **redirects stdout into the file unconditionally**. Put it in a `&&` chain behind a
`db push` that fails and the shell still creates the file, the CLI writes its error message
there, and ~900 lines of generated types are gone.

Two separate commands. Look at the `db push` output. Then run `npm run types`.

The same reasoning means a *silent* failure is worse than a loud one: stale generated types
do not error, they just quietly describe a database that no longer exists. Run `npm run types`
after **every** push, even one that "only" adds a comment or an index.

## The `current_offers` trap

**Adding a column to `offers` does not make it reach the app.** This is the single most
dangerous thing in the schema, and it has already happened once for real
(`max_discount_fils` was invisible until `20260812132330` fixed it).

`current_offers` lists its columns explicitly as of `20260819114038_offers_only_reshape.sql`.
The explicit list does not make the view self-updating — it makes the obligation visible
instead of hiding it behind a `select o.*` that reads as "everything". A new column still
requires the view to be dropped and recreated.

`create or replace view` is **not** sufficient. Postgres refuses it when the new column lands
anywhere but the end of the list, and even when it succeeds it is easy to lose the view's
options. Drop and recreate:

```sql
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
  -- <-- your new column goes here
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
```

That block is the current definition. Copy it, add the column, keep everything else identical.

**`security_invoker = on` is load-bearing.** Without it RLS is evaluated as the view's owner
and the policies on the underlying tables are bypassed — the view becomes a hole straight
through row-level security. It applies to `current_listings` and any new view too.

The failure mode of getting this wrong is silence. The migration applies, `npm run types`
succeeds, nothing errors, and the column simply never arrives in the app. If a freshly added
column is missing from `Database['public']['Views']['current_offers']` in
`mobile/src/lib/database.types.ts`, this is why.

`current_listings` has the same shape of obligation, but `offers` is the table most likely
to grow, so it is the one that bites.

## Rules that hold inside a migration

- **Applied migrations are history.** Never edit a file that has been pushed — add a new one.
- **Never make schema changes through Supabase Studio.** The UI silently desyncs the database
  from `supabase/migrations/`. Curating *data* in Studio is correct and expected; changing
  *schema* there is not.
- **Money is integer fils** (1 AED = 100 fils). **Percentages are integer basis points**
  (`500` = 5.00%). Never floats, never a numeric column for money.
- **Entity tables vs observation tables.** `restaurants`, `platforms`, `listings`, `offers`
  hold stable identity. `offer_observations` and `listing_observations` are append-only —
  never add an `update` path to them; the audit trail is the point.
- **Telemetry FKs are `on delete set null`.** Every FK from `events` / `comparisons` /
  `click_outs` into the catalogue. Under `no action` the seed fixture's reset breaks the
  moment any telemetry row exists — that is exactly what `20260813104819` and
  `20260819114500` were written to fix, after the fact, twice. Do not introduce a third.
- **New columns are additive and nullable** wherever existing rows would otherwise become
  invalid or acquire a meaning nobody recorded. `null` should read as "not known", and the
  column comment should say so.
- **Comment new columns.** The migrations in this repo carry their reasoning in
  `comment on column`, and that reasoning is what makes the next person's decision correct.
- **RLS**: catalogue tables are world-readable including anon (onboarding precedes auth) and
  have **no insert policies on purpose** — data is entered via Studio on `service_role`,
  which bypasses RLS. A new catalogue table follows that pattern; do not "fix" the missing
  write policies.

## After the push

From `mobile/`:

```bash
npm run typecheck && npm run lint && npm run test
```

Then the live suite:

```bash
npm run test:integration
```

An integration failure after a schema change is **usually the drift detector working**, not a
bug — it asserts against the seeded fixture and is supposed to notice when the shape of the
data changes. See the `verify` skill for how to triage it, and `offer-curation` if the change
was to offer data rather than schema.

If the migration changed something the fixture depends on, `supabase/seed.sql` may need
re-applying by hand in the Studio SQL editor — `db push` does not run it.

## Deprecated tables

`items`, `price_observations`, `current_prices`, `comparisons.basket` and
`comparisons.recommended_total_fils` are the old basket model. Their data is preserved and
nothing in `mobile/` reads them. **Write no new migrations that extend them.** Dropping them
is a separate, deliberate decision, not something to slip into an unrelated migration.
