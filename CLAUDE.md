# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repo layout

- `mobile/` — the Expo SDK 57 app (React Native 0.86, React 19.2, expo-router, TS strict). The only npm project in the repo.
- `supabase/` — Supabase CLI project (`project_id = "qaren"`); schema lives entirely in `supabase/migrations/`.
- `web/` — empty placeholder; a Next.js app is planned here (see the comment in the root `.gitignore`).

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

Two suites, deliberately separate. `npm run test` is offline, deterministic, and uses fictional fixtures — engine numbers are chosen for legibility, not copied from the catalogue, so a Studio edit can never break it. `npm run test:integration` (config: `vitest.integration.config.mts`) hits the live project and asserts the seeded Al Mallah totals; it is **supposed** to fail when the catalogue changes, which is what makes it the drift detector. Note `*.integration.test.ts` also matches the default `include` glob, so it is explicitly excluded there — a new integration file needs no config change, but a differently-named one would leak into the offline run.

Supabase (from the repo root):

```bash
npx supabase db push   # apply new migrations to the linked project
npx supabase migration new <name>
```

After any migration, regenerate types from `mobile/` (`npm run types`). `mobile/src/lib/database.types.ts` is generated — never hand-edit it. That script redirects stdout into the file, so **never chain it after a command that can fail** — a failed `db push` writes its error message into the types file and wipes 900 lines.

`supabase/seed.sql` is the development **fixture** — one restaurant across three platforms. It is not catalogue data (real content is curated in Studio and lives only in the database) and it is not a backup. It is a dependency of `npm run test:integration`, which looks the restaurant up by name and its items by `canonical_key`. Two things surprise people: **`db push` does not apply it** (that command runs migrations only; `config.toml` wires it into the local-only `db reset`, and this project has no local stack) so it is pasted into the Studio SQL editor by hand; and it is **destructive by design**, deleting and rebuilding its own rows so re-running leaves one copy rather than duplicating append-only observations. The delete is keyed on `notes = 'qaren:fixture'`, never on the restaurant name — that marker is what stops it from ever reaching a genuinely curated row, so don't widen it.

## Data model

Read `supabase/migrations/20260810120000_init_schema.sql` before touching the schema or writing queries; it documents the reasoning. The invariants:

- **Money is integer fils** (1 AED = 100 fils). Percentages are integer basis points (`500` = 5.00%). Never floats.
- Schema changes only via migration files. Never through the Supabase Studio UI. The UI silently desyncs the database from supabase/migrations/, which is the only reproducible record of the schema.
- Never edit a migration that has been pushed. Applied migrations are history. Add a new one: npx supabase migration new <name>.
- **Entity tables vs observation tables.** Entities (`restaurants`, `items`, `listings`, `platforms`) hold stable identity. Observation tables (`price_observations`, `listing_observations`, `offer_observations`) are **append-only**: INSERT a new row with a fresh `captured_at`; never UPDATE or DELETE. The audit trail is the point.
- **Read through the `current_*` views**, not the raw observation tables: `current_prices`, `current_listings`, `current_offers`. They are `security_invoker = on`, so RLS is evaluated as the calling user — keep that flag on any new view.
- **Adding a column to a table does NOT add it to a view built with `select t.*`.** Postgres expands `*` at view-creation time. `current_offers` is defined that way, so any new `offers` column needs a `drop view` + `create view` migration or the app simply never sees it — silently, with no error. This already bit `offers.max_discount_fils` (see `20260812132330`). `create or replace view` is not enough when the new column lands mid-list.
- **`items.canonical_key`** (lowercase-kebab, e.g. `chicken-shawarma-wrap`) is what makes the same dish equal across platforms. Every item needs one; retrofitting is painful.
- **RLS**: catalogue tables are world-readable (anon included — onboarding precedes auth) and have **no insert policies on purpose**. Catalogue data is entered via Supabase Studio, which uses `service_role` and bypasses RLS. Don't "fix" the missing write policies. `user_profiles`/`user_subscriptions` are owner-scoped; `events`/`comparisons`/`click_outs` are insert-only (clients write, clients can't read back).
- **Offers**: terms are identity. If an offer's value, min spend, or conditions change, that's a **new `offers` row** — never an update. An offer dies via an `offer_observations` row with `is_live = false`.
- **`click_outs` is logged before the redirect fires** — analytics must not depend on the deep link succeeding.
- `comparisons` stores the counterfactual (`default_platform_id`, `recommended_platform_id`, `savings_vs_default_fils`, `oldest_captured_at`) as first-class columns, not buried in jsonb. Keep it that way.
- After any db push, run npm run types in mobile/. Stale generated types fail silently.
- `@supabase/supabase-js` is not yet a dependency — no client is wired up in the app.

## Mobile app

The UI is currently a stub: `src/app/_layout.tsx` returns `<Stack />` and `src/app/index.tsx` renders one centered `<Text>`. There are no components, no theme module, and no tabs — the Expo starter was stripped in `b8f5a88`. Don't assume scaffolding exists; check first.

- Routes are files under `mobile/src/app/` (expo-router).
- Path aliases: `@/*` → `./src/*`, `@/assets/*` → `./assets/*`.
- `typedRoutes` and `reactCompiler` are enabled in `app.json` — route strings are type-checked, and manual `useMemo`/`useCallback` is usually unnecessary.
- Styling is NativeWind classes only. `tailwind.config.js` has an empty `theme.extend`, so no Qaren palette exists yet — define one there before building screens rather than reaching for stock Tailwind colors.
- Web-specific behavior goes in a `.web.tsx` / `.web.ts` sibling, not in `Platform.OS` branches inside the native file.

## Stack 

TypeScript everywhere. mobile/: Expo + Expo Router + NativeWind + TanStack Query. web/:    Next.js + Tailwind. data:    Supabase (Postgres/Auth/RLS/Edge Functions) via supabase-js. ship:    EAS Build / Submit / Update. PostHog RN SDK.


## Conventions
- All money in fils (integer). Percentages in basis points (500 = 5.00%). Never floats. Format only at render.
- The comparison engine lives in mobile/src/lib/compare/ — pure functions, fully unit tested, no React Native or Supabase imports. That purity is enforced by `no-restricted-imports` in `eslint.config.js`, not just by convention. Rounding happens in exactly one place (`money.ts`'s `applyBps`, half-up); adding a second rounding site is how totals stop reconciling. Discounts are modelled as **modifiers targeting one bill component** (`item_subtotal` / `delivery_fee` / `service_fee`): same component competes, different components stack. `compare()` returns `recommended: PlatformQuote | null` — null means no platform can fulfil the basket, and that is a real state, not an error.
- `src/lib/queries/` is the adapter layer, and the only place allowed to know both Supabase and the engine. `candidate-mapping.ts` is pure (row objects in, `PlatformCandidate[]` out) and unit-tested offline; `build-candidates.ts` does the fetching. Three rules encoded there, each guarding against quoting a platform cheaper than it really is: **additive fees (`delivery_fee_fils`, `service_fee_bps`) must be present or the platform is excluded**, while gates that only restrict (`min_order_fils`) default to permissive; **payment-bound offers are surfaced but never computed**, since whether they apply depends on how the user pays; and **`isFirstOrder` defaults to false**, because nothing in the schema records it. The adapter's `excluded` ("we lack the data") is a different type from the engine's `Ineligibility` ("this order can't be placed here") on purpose — they are different sentences to show a user.
- NativeWind classes only in mobile/. No StyleSheet.create, no inline style objects, no raw hex values outside tailwind.config.js.
- Zod-validate everything crossing a boundary.
- Only EXPO_PUBLIC_-prefixed env vars reach the app, and they are inlined into the shipped bundle. - The Supabase publishable/anon key belongs there. The service_role key must never appear in mobile/ or web/ client code.
- Never add a native module or permission without flagging it first — it costs a new binary and a store review cycle.


## Expo 57

Expo changes substantially between SDK's. Check the versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing Expo code rather than relying on older API memory.
