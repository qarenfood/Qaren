---
name: verify
description: Use before declaring any Qaren change done — running typecheck, lint and the Vitest suites from mobile/, knowing which of the two suites covers what, and reading an integration failure as catalogue drift rather than a bug.
---

# Verifying a change

All commands run from `mobile/` — the only npm project in the repo.

## The loop

```bash
npm run typecheck && npm run lint && npm run test
```

Chaining is correct here: these three only read. (Contrast `npm run types`, which redirects
stdout into a source file and must **never** be chained behind something that can fail — see
the `supabase-migration` skill.)

Then, when the change touched the database, the schema, or the engine's reading of it:

```bash
npm run test:integration
```

## What the offline suite actually covers

`npm run test` runs Vitest over `src/lib/compare/` and `src/lib/queries/` — and nothing else.
Those are pure TypeScript with no React Native imports, which is why a plain runner is enough
and why the purity is enforced by `no-restricted-imports` in `eslint.config.js` rather than
left to convention.

**There is no component test setup.** Anything importing React Native needs `jest-expo` or an
RN-aware environment, deliberately not installed. So:

> A green `npm run test` says nothing about whether a screen renders.

A UI change is verified by running the app (`npm run ios`, `npm run android`, `npm run web`),
not by the suite. Say so plainly rather than letting a passing run imply coverage that does
not exist.

### The alias trap

`vitest.config.mts` declares the `@` alias separately from `tsconfig.json` because
**Vitest does not read `paths` from tsconfig**. The two must be kept in sync by hand.

Symptom: an import that `npm run typecheck` accepts fails at runtime under Vitest with an
unresolved module. Cause: the alias is missing from `vitest.config.mts` (or from
`vitest.integration.config.mts`, which declares its own copy). Not a broken import — a missing
alias.

The config is `.mts` rather than `.ts` because the package is CommonJS.

## Two suites, deliberately different

|  | `npm run test` | `npm run test:integration` |
| --- | --- | --- |
| Config | `vitest.config.mts` | `vitest.integration.config.mts` |
| Network | none | hits the **linked** Supabase project |
| Data | fictional fixtures, numbers chosen for legibility | the seeded fixture in the real database |
| A catalogue edit | cannot break it | **is supposed to** break it |

The offline suite's engine numbers are invented, not copied from the catalogue, precisely so
that someone curating an offer in Studio can never turn it red.

The integration suite is the opposite: `build-candidates.integration.test.ts` asserts the
seeded **offer set** per platform — which offers reach each platform, what each is worth, and
that conditions and freshness survive the trip through the view, the mapper and the engine.
It is the only thing verifying that the engine and the database agree. Its failing is
information, not necessarily a defect.

### Triaging a red integration run

In order:

1. **Was `supabase/seed.sql` re-applied?** `npx supabase db push` does **not** run it — it
   applies migrations only. It is pasted into the Studio SQL editor by hand. If the fixture is
   missing or half-applied, the suite cannot pass. Its own verification query at the bottom of
   the file expects exactly `1 / 5 / 3 / 3 / 15 / 5 / 5`.
2. **Did the catalogue or fixture change on purpose?** Then the assertions are stale and
   updating them *is* the fix. This is the drift detector doing its job.
3. **Did a migration change the shape of the data?** A new or renamed column, a changed view.
   Go to `supabase-migration` — and check the column actually reached `current_offers`.
4. **Only then**: the code is wrong.

Also: it needs `EXPO_PUBLIC_`-prefixed credentials in the environment (loaded via `loadEnv` in
its config). A wholesale failure to connect is a missing `.env`, not drift.

### One naming rule

`*.integration.test.ts` also matches the default `include` glob, so it is **explicitly excluded**
in `vitest.config.mts`. A new integration file needs no config change — but a *differently
named* one (say `live-checks.test.ts`) leaks into the offline suite and starts hitting the
network from `npm run test`. Name integration files `*.integration.test.ts`.

## What to run for what

| Change | Verify with |
| --- | --- |
| Engine (`src/lib/compare/`) or adapter (`src/lib/queries/`) | full loop |
| Schema migration | full loop, then `test:integration` — see `supabase-migration` |
| Curated offers / catalogue data | `test:integration` only — see `offer-curation` |
| UI, components, routes | `typecheck` + `lint`, then **run the app**; the suite does not cover it |
| Generated types (`npm run types`) | `typecheck` immediately — stale types fail silently |

## Reporting the result

Report what actually happened. If a suite fails, say so and show the output; if a step was
skipped — no `.env` for the integration run, no simulator to check a screen on — say that
rather than implying the change is verified. "Typecheck, lint and the offline suite pass; the
integration suite was not run" is a complete and honest answer. A green offline suite alone
is not "verified".
