# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repo layout

- `mobile/` — the Expo SDK 57 app (React Native 0.86, React 19.2, expo-router, TS strict). The only npm project in the repo.
- `supabase/` — Supabase CLI project (`project_id = "qaren"`); schema lives entirely in `supabase/migrations/`.
- `web/` — empty placeholder; a Next.js app is planned here (see the comment in the root `.gitignore`).

## Product

**Qaren compares offers and discounts across delivery platforms. It does not compare prices.**

The user picks a restaurant (or browses platform-wide offers) and gives an approximate order value.
The app shows, for each platform, the offers that are live right now, which platform's best offer
nets the largest saving at that order value, and how recently each offer was seen.

**There is no basket, no menu browser, and no per-item price comparison.** If a task appears to
need one, the task has been misread — check here before building it. The app never asks the user
what they are ordering, only roughly what it costs.

The pivot away from basket comparison buys two things, and they change what "good" looks like:

- **Every offer type is displayable.** The basket engine could only compute `percent_off`,
  `flat_off`, and `free_delivery`; `bogo` and `other` were surfaced as `UnmodelledOffer` and got no
  further. Offers-only shows all five. Computability is now a presentation detail — a computed
  saving is a nice-to-have next to the offer, not a filter for whether the offer appears at all.
- **Payment-bound offers are first-class.** `offers.payment_method_bound` rows ("Visa only") were
  previously surfaced but never computed. Surfacing *is* the product now, so they render like any
  other offer. They are still never computed: whether a card offer applies depends on how the user
  pays, and nothing in the schema records that.

## Commands

All npm scripts run from `mobile/`:

```bash
npm start              # expo start
npm run ios            # or: android, web
npm run typecheck      # tsc --noEmit
npm run lint           # expo lint
npm run test           # vitest run
npm run test:watch     # vitest
npm run test:integration  # live checks against the LINKED Supabase project
npm run types          # regenerate src/lib/database.types.ts from the LINKED Supabase project
```
ship: eas build --profile preview · eas update --branch preview web/: npm run dev · npm run build (from Week 4)

The check loop is `npm run typecheck && npm run lint && npm run test`.

Vitest covers `src/lib/compare/` and `src/lib/queries/` — pure TypeScript with no React Native imports, which is why a plain runner is enough. Config lives in `vitest.config.mts` (`.mts` because the package is CommonJS), and it declares the `@` alias separately: **Vitest does not read `paths` from `tsconfig.json`**, so an import that type-checks will still fail at runtime if the alias is missing. There is no component test setup — testing anything that imports React Native needs `jest-expo` or a RN-aware environment, deliberately not installed yet.

Two suites, deliberately separate. `npm run test` is offline, deterministic, and uses fictional fixtures — engine numbers are chosen for legibility, not copied from the catalogue, so a Studio edit can never break it. `npm run test:integration` (config: `vitest.integration.config.mts`) hits the live project and asserts against the seeded fixture; it is **supposed** to fail when the catalogue changes, which is what makes it the drift detector. `build-candidates.integration.test.ts` asserts the seeded *offer set* per platform — which offers reach each platform, what each one is worth, and that conditions and freshness survive the trip through the view, the mapper and the engine. Note `*.integration.test.ts` also matches the default `include` glob, so it is explicitly excluded there — a new integration file needs no config change, but a differently-named one would leak into the offline run.

Supabase (from the repo root):

```bash
npx supabase db push   # apply new migrations to the linked project
npx supabase migration new <name>
```

After any migration, regenerate types from `mobile/` (`npm run types`). `mobile/src/lib/database.types.ts` is generated — never hand-edit it. That script redirects stdout into the file, so **never chain it after a command that can fail** — a failed `db push` writes its error message into the types file and wipes 900 lines.

`supabase/seed.sql` is the development **fixture** — one restaurant (`Al Mallah`) across three platforms, carrying **five offers and their five `offer_observations` rows**, one per case the app must render: a Talabat `percent_off` (capped, so its saving is a bound), a Talabat `flat_off` that is **platform-wide** (`listing_id` null), a Keeta `bogo` (uncomputable, and titled — it renders blank otherwise), a Deliveroo `free_delivery` (first-order-only), and a Deliveroo Visa-bound `percent_off`. Those offers, plus the three `listing_observations` rows that give each platform its fees, are the part that matters now. **Two deletes, not one:** listing-scoped offers cascade away with the restaurant, but the platform-wide row does not — it is removed by `delete from offers where source = 'qaren:fixture'`, and dropping that line makes the fixture duplicate on every run. It also seeds 5 items and 15 `price_observations` — leftovers of the deprecated basket model, kept only so the fixture still loads cleanly. It is not catalogue data (real content is curated in Studio and lives only in the database) and it is not a backup. Two things surprise people: **`db push` does not apply it** (that command runs migrations only; `config.toml` wires it into the local-only `db reset`, and this project has no local stack) so it is pasted into the Studio SQL editor by hand; and it is **destructive by design**, deleting and rebuilding its own rows so re-running leaves one copy rather than duplicating append-only observations. The delete is keyed on `notes = 'qaren:fixture'`, never on the restaurant name — that marker is what stops it from ever reaching a genuinely curated row, so don't widen it.

## Data model

Read `supabase/migrations/20260810120000_init_schema.sql` before touching the schema or writing queries; it documents the reasoning. The invariants:

**Offers — the core of the product:**

- **`offers` is the primary table.** Terms are identity. If an offer's value, min spend, cap, or conditions change, that is a **new `offers` row** — never an update.
- **Offers carry no start or expiry date.** Liveness comes only from `offer_observations.is_live`, and an offer dies via a new observation row with `is_live = false`. `current_offers.last_seen_at` is therefore the freshness signal, and in an offers-only app it is **user-visible**: an offer last seen three weeks ago is not the same claim as one seen this morning. Surface the age; don't quietly present stale offers as current.
- **An offer with zero `offer_observations` rows is invisible.** It never appears in `current_offers`, no matter how correct the `offers` row is. This is the most common curation mistake — `supabase/seed.sql` §7 is annotated "NOT OPTIONAL" for exactly this reason.
- **`offers.listing_id` is nullable**: `null` means platform-wide, a value means scoped to one restaurant×platform pairing. Both must render, and a restaurant's offer list is the union of the two.
- `offers.type` is one of `percent_off`, `flat_off`, `free_delivery`, `bogo`, `other` (checked constraint). `value` is bps for `percent_off` and fils for `flat_off`, and is null for the rest. `max_discount_fils` caps a percentage; nearly every real percent offer has one, and ignoring it overstates the discount.
- **`offers.title`** is the card headline. Leave it null for `percent_off`/`flat_off`/`free_delivery` — the app formats those from `type` + `value`. It is effectively required for `bogo` and `other`, which have nothing to derive a headline from and render blank without it.
- **`offers.ends_at` is a claim; `offer_observations.is_live` is a fact.** `ends_at` is the expiry the platform published (null = none published, which is the common case and is *not* "runs forever"). An offer can outlive its printed date or vanish long before it. `current_offers` requires both — still observed live, and not past `ends_at` — so an expired offer leaves the view on its own. Keep both signals; neither replaces the other.
- **A new `offers` column does NOT reach the app on its own.** `current_offers` now lists its columns explicitly (`20260819114038`) rather than `select o.*`, so adding a column to `offers` still requires a `drop view` + `create view` migration with `security_invoker = on` restored — the explicit list just makes that obligation visible instead of hiding it behind a wildcard that reads as "everything". `create or replace view` is not enough when the new column lands mid-list. The failure is silent: the column simply never arrives. This already bit `offers.max_discount_fils` (see `20260812132330`), and it is the single most dangerous trap in the schema now that `offers` is the table most likely to grow.

**General:**

- **Money is integer fils** (1 AED = 100 fils). Percentages are integer basis points (`500` = 5.00%). Never floats.
- Schema changes only via migration files. Never through the Supabase Studio UI. The UI silently desyncs the database from supabase/migrations/, which is the only reproducible record of the schema.
- Never edit a migration that has been pushed. Applied migrations are history. Add a new one: npx supabase migration new <name>.
- **Entity tables vs observation tables.** Entities (`restaurants`, `platforms`, `listings`, `offers`) hold stable identity. Observation tables (`offer_observations`, `listing_observations`) are **append-only**: INSERT a new row with a fresh `captured_at`; never UPDATE or DELETE. The audit trail is the point.
- **Read through the `current_*` views**, not the raw observation tables: `current_offers`, `current_listings`. They are `security_invoker = on`, so RLS is evaluated as the calling user — keep that flag on any new view.
- `listings` (restaurant×platform) and `listing_observations` / `current_listings` stay **live**: fee data is what makes `free_delivery` mean a number, and what lets the app show the real cost of ordering alongside the offer.
- **RLS**: catalogue tables are world-readable (anon included — onboarding precedes auth) and have **no insert policies on purpose**. Catalogue data is entered via Supabase Studio, which uses `service_role` and bypasses RLS. Don't "fix" the missing write policies. `user_profiles`/`user_subscriptions` are owner-scoped; `events`/`comparisons`/`click_outs` are insert-only (clients write, clients can't read back).
- **`click_outs` is logged before the redirect fires** — analytics must not depend on the deep link succeeding.
- `comparisons` stores the counterfactual (`order_value_fils`, `default_platform_id`, `recommended_platform_id`, `recommended_offer_id`, `savings_vs_default_fils`, `oldest_captured_at`) as first-class columns, not buried in jsonb. Keep it that way. `order_value_fils` is what the user typed in, and without it no other number in the row can be interpreted. `recommended_offer_id` records which offer won, not just which platform — offers are immutable, so it stays truthful forever; null is a real answer (nothing applied). Every telemetry FK is `on delete set null`, including this one (`20260819114500`) — under `no action` the seed fixture's reset breaks as soon as any comparison exists.
- After any db push, run npm run types in mobile/. Stale generated types fail silently.
- The Supabase client is wired up in `mobile/src/lib/supabase.ts` (`@supabase/supabase-js`, typed with `<Database>`, `persistSession: false` since there is no auth and no AsyncStorage yet). Import it from there; don't call `createClient` a second time. Dropping the `<Database>` type argument still compiles and returns `any` from every query, silently.

### Deprecated (basket model)

These still exist in Postgres and their data is preserved. **Write no new queries against them, and don't extend them.**

- `items` — the menu. Its `canonical_key` column (lowercase-kebab, e.g. `chicken-shawarma-wrap`) existed to make the same dish equal across platforms; nothing compares dishes any more.
- `price_observations` and the `current_prices` view — per-item, per-listing prices.
- `comparisons.basket` (jsonb `[{item_id, qty}]`) and `comparisons.recommended_total_fils` — shaped for basket totals. The rest of `comparisons` is still live.
- Nothing in `mobile/` reads them any more. `mapPrices`, `CurrentPriceRow`, `BuildCandidatesInput.itemIds`, `BasketLine`, `PlatformCandidate.prices` and the whole `PlatformQuote` bill surface were deleted outright, not deprecated — `quote.ts` became `platform-offers.ts` and returns offers rather than a total.

They are **not dropped**. Dropping them is a separate, deliberate migration to be decided later — not a licence to start using them again in the meantime.

## Mobile app

The UI is currently a stub: `src/app/_layout.tsx` returns `<Stack />` and `src/app/index.tsx` renders one centered `<Text>`. There are no components, no theme module, and no tabs — the Expo starter was stripped in `b8f5a88`. Don't assume scaffolding exists; check first. Nothing in the UI has ever rendered a basket, so the pivot costs no shipped screens.

The offers-only flow needs roughly three screens: a restaurant (or platform) picker, an order-value input, and an offers list grouped by platform with each offer's freshness and a click-out to the platform. Build that, not a menu browser.

- Routes are files under `mobile/src/app/` (expo-router).
- Path aliases: `@/*` → `./src/*`, `@/assets/*` → `./assets/*`.
- `typedRoutes` and `reactCompiler` are enabled in `app.json` — route strings are type-checked, and manual `useMemo`/`useCallback` is usually unnecessary.
- Styling is NativeWind classes only. `tailwind.config.js` has an empty `theme.extend`, so no Qaren palette exists yet — define one there before building screens rather than reaching for stock Tailwind colors.
- Web-specific behavior goes in a `.web.tsx` / `.web.ts` sibling, not in `Platform.OS` branches inside the native file.

## Stack 

TypeScript everywhere. mobile/: Expo + Expo Router + NativeWind + TanStack Query. web/:    Next.js + Tailwind. data:    Supabase (Postgres/Auth/RLS/Edge Functions) via supabase-js. ship:    EAS Build / Submit / Update. PostHog RN SDK.


## Conventions
- All money in fils (integer). Percentages in basis points (500 = 5.00%). Never floats. Format only at render.
- The comparison engine lives in mobile/src/lib/compare/ — pure functions, fully unit tested, no React Native or Supabase imports. That purity is enforced by `no-restricted-imports` in `eslint.config.js`, not just by convention. Rounding happens in exactly one place (`money.ts`'s `applyBps`, half-up); adding a second rounding site is how numbers stop reconciling.
- **Its input is offers plus platform fees. There is no basket and no order value** — the app never asks what the user is ordering or what it costs. That single absence defines the engine: it cannot compute a bill, so it describes offers instead.
- **A saving is exact, bounded, or unknown**, decided in one place (`savingFor` in `modifiers.ts`) so the rule cannot drift between engine and adapter. `free_delivery` is exact (the delivery fee is known) and so is `flat_off` (the offer states it); a *capped* `percent_off` yields `up_to` the cap; an uncapped one, `bogo`, `other`, and anything `payment_method_bound` yield unknown. **Only exact savings are summed** — adding a bound overstates the total, the one direction of error this product cannot afford. `bestSavingFils` is `null`, never `0`, when nothing is computable: "we cannot say" and "saves nothing" are different claims and the UI renders them differently.
- Savings are still modelled as **modifiers targeting one bill component** (`order_value` / `delivery_fee` / `service_fee`): same component competes, different components stack. `target` now also decides computability — a modifier on `delivery_fee` has a known base, one on `order_value` or `service_fee` does not.
- **`min_spend_fils` and `first_order_only` are shown, never enforced.** With no order value there is nothing to test a minimum against, and nothing in the schema records whether this is a first order — the old engine defaulted that to false and so silently hid every first-order offer. They ride on the offer as conditions. The only thing that removes a platform is its listing being unavailable.
- `compare()` returns `recommended: PlatformOffers | null` — null means no platform has a live offer at all, and that is a real state, not an error.
- `src/lib/queries/` is the adapter layer, and the only place allowed to know both Supabase and the engine. `candidate-mapping.ts` is pure (row objects in, `PlatformCandidate[]` out) and unit-tested offline; `build-candidates.ts` does the fetching. Its live reads are `listings` (with embedded `platforms`), `current_listings`, `current_offers`, `subscriptions`, and `user_subscriptions` — `current_offers` is keyed on `platform_id` only, so `mapOffers` does the listing narrowing client-side and a restaurant's list is the union of its listing-scoped and platform-wide offers. `mapOffers` returns two things from one pass: a `DisplayOffer` for **every** in-scope row, and a `Modifier` only for the rows whose arithmetic we model. Rules encoded there: **additive fees (`delivery_fee_fils`, `service_fee_bps`) must be present or the platform is excluded from ranking** — but its offers are still listed, because "we can't compute the saving" is not "we can't show the offer"; gates that only restrict (`min_order_fils`) default to permissive; and **payment-bound offers are surfaced but never computed**, since whether they apply depends on how the user pays. The adapter's `excluded` ("we lack the data") is a different type from the engine's `Ineligibility` ("this restaurant is not orderable here") on purpose — they are different sentences to show a user.
- NativeWind classes only in mobile/. No StyleSheet.create, no inline style objects, no raw hex values outside tailwind.config.js.
- Zod-validate everything crossing a boundary.
- Only EXPO_PUBLIC_-prefixed env vars reach the app, and they are inlined into the shipped bundle. - The Supabase publishable/anon key belongs there. The service_role key must never appear in mobile/ or web/ client code.
- Never add a native module or permission without flagging it first — it costs a new binary and a store review cycle.


## Expo 57

Expo changes substantially between SDK's. Check the versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing Expo code rather than relying on older API memory.
