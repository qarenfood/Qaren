# Running `spec` in the Qaren repo

Read this before gathering. It says where the facts live, what the components library must
cover, and which constraints the generated page must never contradict.

## Where the facts are

| Need | Source |
| --- | --- |
| Product definition, boundaries, conventions | `CLAUDE.md` |
| Schema and the reasoning behind it | `supabase/migrations/20260810120000_init_schema.sql` |
| The offers-only reshape and the view contract | `supabase/migrations/20260819114038_offers_only_reshape.sql` |
| **The UI contract** — every state a component must render | `mobile/src/lib/compare/types.ts` |
| Saving rules (exact / bounded / unknown) | `mobile/src/lib/compare/modifiers.ts` (`savingFor`) |
| Adapter rules, exclusion vs ineligibility | `mobile/src/lib/queries/candidate-mapping.ts` |
| Realistic sample data for the components | `supabase/seed.sql` (five offers, one per case) |
| Stack versions | `mobile/package.json` |
| Token targets | `mobile/tailwind.config.js`, `mobile/src/global.css` |
| Milestones | `git log --oneline --no-merges` |

Read `CLAUDE.md` fully. It is the product definition, and its "Product" section already contains
the sharpest statement of the problem and the boundary.

## PRD tab — raw material

**The boundary is the most important sentence in the spec.** Qaren compares offers and discounts
across delivery platforms; it does **not** compare prices. There is no basket, no menu browser
and no per-item comparison. The app never asks what the user is ordering, only roughly what it
costs. State this in the problem section, not a footnote — building a menu browser is the
specific failure this product is defined against.

**The solution, in the product's own terms.** The user picks a restaurant (or browses
platform-wide offers) and gives an approximate order value. For each platform the app shows the
offers live right now, which platform's best offer nets the largest saving at that value, and
how recently each offer was seen.

**Vocabulary to define once and use in all three tabs:** offer, listing (restaurant × platform),
observation, live, last seen, platform-wide vs listing-scoped, exact / bounded / unknown saving.

**Milestones — completed ones come from the history**, roughly:

1. Expo app + Supabase schema scaffolded (`c87ec8b`), starter stripped, NativeWind v4 in
   (`b8f5a88`), Supabase client wired (`b382dfe`).
2. Comparison engine with subscriptions and upsell (`21aa1e9`), tests decoupled from catalogue
   data (`695e798`).
3. Adapter mapping Supabase rows to engine inputs (`912ee10`), dev fixture checked in
   (`374c1fd`).
4. **The offers-only pivot** — schema reshaped (`8dc0de8`), engine and adapter rewritten
   (`ea28356`). This is the most recent milestone and the reason the spec is being written.
5. **Next, and not yet started: the UI.** `src/app/` is `_layout.tsx` returning `<Stack />` and
   an `index.tsx` rendering one centered `<Text>`. Three screens are needed — restaurant/platform
   picker, order-value input, offers list grouped by platform with freshness and a click-out.
6. Then `web/` (Next.js + Tailwind), and EAS preview builds / updates.

Roadmap hints in `CLAUDE.md` mention `web/` landing in Week 4 and `eas build --profile preview`.

## Design tab — token targets

**Nothing exists yet, and that is why this tab matters.** `mobile/tailwind.config.js` has
`theme: { extend: {} }` — there is no Qaren palette. `mobile/src/global.css` defines
`--font-display: Spline Sans, …`, `--font-mono`, `--font-rounded` and `--font-serif`, all
annotated "currently unconsumed — map them into `theme.fontFamily` in tailwind.config.js when
Qaren's typography is decided". The one brand colour committed anywhere is the splash background
`#208AEF` in `mobile/app.json` (with an Android adaptive-icon background `#E6F4FE`).

So the colour and typography sections have a precise job: **produce the `theme.extend` block
those two files are waiting for.** Render each token as a swatch or specimen *and* as a
copy-ready fragment:

```js
// mobile/tailwind.config.js
theme: {
  extend: {
    colors: { /* … */ },
    fontFamily: { /* … */ },
  },
},
```

Treat `#208AEF` as the existing anchor unless the direction argues for changing it — and if it
changes, say so explicitly, because the splash screen and adaptive icon would need updating too.

**Styling constraints the page must respect** (from `CLAUDE.md`):

- **NativeWind classes only.** No `StyleSheet.create`, no inline style objects, no raw hex
  anywhere outside `tailwind.config.js`.
- The components library therefore shows **NativeWind class strings**, not CSS. The HTML
  rendering is a *visual proxy* for React Native — say so in the tab, so nobody copies the CSS.
- Web-specific behaviour lives in `.web.tsx` siblings, never `Platform.OS` branches.
- `reactCompiler` is on, so manual `useMemo`/`useCallback` is usually unnecessary.
- Money is integer **fils** (1 AED = 100 fils), percentages integer **bps** (500 = 5.00%).
  Formatting happens only at render — the components library is exactly where the AED format is
  decided.

## Design tab — the components library inventory

**Derived from `mobile/src/lib/compare/types.ts`, not invented.** That file names every state the
UI can receive. The library is complete when each row below has a rendering, and each visually
distinct where the meaning differs.

| Engine type / field | Component and states |
| --- | --- |
| `DisplayOffer.type` (5 values) | Offer card per type: `percent_off`, `flat_off`, `free_delivery`, `bogo`, `other`. `title` is null for the first three (app formats from type + value) and **effectively required** for `bogo`/`other`, which render blank without it. |
| `OfferSaving` | Three renderings — `exact`, `up_to` (bounded by a cap), `unknown`. Never collapse them into one treatment. |
| `PlatformOffers.bestSavingFils` | A figure, **or `null` — which is not `0`**. "We cannot say" and "saves nothing" are different cards. |
| `OfferConditions` | Three chips: min spend, first-order-only, payment-bound (e.g. "Visa"). **Shown, never enforced** — the design must not imply they filter anything. |
| `DisplayOffer.lastSeenAt` | Freshness badge, fresh vs stale. User-visible by design: an offer last seen three weeks ago is a weaker claim than one seen this morning. |
| `DisplayOffer.endsAt` | Published-expiry line — a platform *claim*, distinct from observed liveness. |
| `DisplayOffer.code` | Promo code with a copy affordance. |
| `DisplayOffer.termsText` / `termsUrl` | Terms disclosure and outbound link. |
| `PlatformOffers.fees` | Platform group header with its fee line — delivery fee, service fee, min order. This is what gives `free_delivery` a number. |
| `PlatformOutcome: 'unavailable'` / `Ineligibility` | Listing-unavailable state — the only thing that removes a platform. |
| `ExcludedPlatform` (adapter) | "Offers shown, not ranked" notice, for a platform missing fee data. **A different sentence** from unavailable — do not reuse the same component. |
| `ComparisonResult.recommended: null` | Empty state: no platform has a live offer. A real answer, not an error — design it as such. |
| `ComparisonResult.savingsVsDefaultFils` | The counterfactual against the user's default platform. |
| `UpsellOpportunity` | Subscription upsell card, including `wouldBecomeRecommended` and a nullable price. |

Plus the screen-level pieces the three screens need: restaurant search/picker row, platform
browse entry, order-value input (approximate, in AED, formatted from fils), platform group
section, and the **click-out button** — noting that `click_outs` is logged *before* the redirect
fires, so the button has a committed state independent of whether the deep link succeeds.

Use `supabase/seed.sql` for realistic sample content: it carries exactly one offer per case —
a capped Talabat `percent_off`, a platform-wide `flat_off`, a Keeta `bogo` (titled), a Deliveroo
first-order `free_delivery`, and a Deliveroo Visa-bound `percent_off`.

## Tech tab — reports, never proposes

**Stack** (versions from `mobile/package.json`): TypeScript throughout; Expo SDK 57 +
expo-router + NativeWind 4 + TanStack Query on mobile (React Native 0.86, React 19.2);
Next.js + Tailwind planned for `web/`; Supabase (Postgres / Auth / RLS / Edge Functions) via
`@supabase/supabase-js`; EAS Build / Submit / Update; PostHog RN SDK; Vitest for the pure
modules; Zod at boundaries.

**Schema** — draw the ERD from the migrations, and group tables by kind:

- **Entities**: `zones`, `platforms`, `restaurants`, `listings`, `offers`, `subscriptions`.
- **Observations, append-only**: `offer_observations`, `listing_observations`. Never updated,
  never deleted; the audit trail is the point.
- **Views, the sanctioned read path**: `current_offers`, `current_listings`, both
  `security_invoker = on`.
- **Users**: `user_profiles`, `user_subscriptions` (owner-scoped RLS).
- **Telemetry, insert-only**: `events`, `comparisons`, `click_outs`.
- **Deprecated — present, preserved, not dropped**: `items`, `price_observations`,
  `current_prices`, `comparisons.basket`, `comparisons.recommended_total_fils`. Mark them
  clearly; undocumented dead tables get used.

Points the diagram cannot carry, which the tab must state:

- **`offers` is immutable.** Terms are identity — changed terms are a new row.
- **Liveness comes only from `offer_observations.is_live`**; `offers.ends_at` is the platform's
  published claim. `current_offers` requires both.
- **An offer with zero observations is invisible.**
- **`offers.listing_id` nullable** = platform-wide vs listing-scoped; a restaurant's list is the
  union.
- **A new `offers` column does not reach the app on its own** — `current_offers` must be dropped
  and recreated with `security_invoker = on` restored.
- **RLS**: catalogue tables are world-readable including anon, with no insert policies on
  purpose; curation happens in Studio on `service_role`.
- Units: integer fils, integer bps, never floats.

Link the Tech tab's claims to the `supabase-migration`, `offer-curation` and `verify` skills for
the procedures behind them, rather than restating those procedures here.

## Suggested Artifact identity

Title `Qaren Product Spec`, favicon 📋. Keep both stable across every redeploy.
