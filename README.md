# Qaren
 
**Status: discontinued (August 2026).** This repository holds the backend and comparison engine. The mobile app's screens were never built.
 
Qaren was meant to answer one question for people in the UAE: *which delivery app has the best offer at this restaurant right now?* For a chosen restaurant, it would list the live offers and discounts on each platform, show how recently each offer was seen, and point to the best one. It compares **offers, not menu prices**: there is no basket and no per-item price comparison.
 
We stopped after looking into the legal and terms-of-service risk of collecting offer data from the delivery platforms. The code is published as a portfolio project.
 
Built by Abdullah Shahin and [co-founder's name]. Parts of the code were written with Claude Code; see [AI-assisted development](#ai-assisted-development).
 
## What's here
 
| Part | What it is |
|---|---|
| `supabase/migrations/` | The PostgreSQL schema: 7 versioned migrations, applied with the Supabase CLI |
| `mobile/src/lib/compare/` | The comparison engine: pure TypeScript, no React Native or database imports |
| `mobile/src/lib/queries/` | The adapter layer between Supabase and the engine |
| `mobile/` | Expo (React Native) app shell; the UI is a placeholder |
| `design.md` | Product and visual design notes |
 
## Design decisions
 
**Never overstate a saving.** Every offer's saving is classified in one place as `exact` (a flat discount, free delivery when the fee is known), `up_to` (a percentage with a cap) or `unknown` (an uncapped percentage, buy-one-get-one, card-only offers). Only exact savings are ever added together, because adding a bound would overstate the total. "We can't say" (`null`) and "saves nothing" (`0`) are different results.
 
**Every live offer is shown, even if it can't be priced.** Card-specific offers ("Visa only") and buy-one-get-one deals are listed like any other offer; they just carry an unknown saving.
 
**Offers are immutable; observations are append-only.** If an offer's terms change, that is a new `offers` row, never an update. Whether an offer is live comes only from `offer_observations`, which are insert-only, so every offer has a full history of when it was seen. The app reads through `current_*` views, and `last_seen_at` is shown to the user so a three-week-old offer doesn't look like this morning's.
 
**Money is integers.** Amounts are stored in fils (1 AED = 100 fils) and percentages in basis points (500 = 5.00%). Rounding happens in exactly one function.
 
**Row-level security on every table.**
 
- Catalogue tables (restaurants, platforms, listings, offers) are readable by anyone, including signed-out users, and have no write policies: catalogue data is entered by an admin through the Supabase dashboard.
- User tables are visible only to their owner.
- Analytics tables (`events`, `comparisons`, `click_outs`) are insert-only: the app can write to them but never read them back.
- Views use `security_invoker`, so these rules also apply through them.
 
**The engine is kept pure on purpose.** `src/lib/compare/` cannot import React Native or Supabase; a lint rule (`no-restricted-imports`) enforces this, which is what lets it be tested with a plain test runner.
 
## Tests
 
About 80 tests in Vitest:
 
- **Offline suite** (`npm run test`): the engine, money helpers, saving rules and the database-row-to-engine mapping, using fictional fixtures so a data change can never break them.
- **Integration suite** (`npm run test:integration`): checks the live database against a seeded fixture (one restaurant on three platforms with five offers, one per offer type). It is meant to fail when the data changes, which makes it a drift detector.
 
## Running it
 
Requires Node.js and the Supabase CLI.
 
```bash
cd mobile
npm install
npm run typecheck && npm run lint && npm run test   # offline checks
```
 
To run the app or the integration tests you need your own Supabase project:
 
1. Copy `mobile/.env.example` to `mobile/.env` and fill in your project URL and publishable key.
2. Apply the schema: `npx supabase db push` from the repository root.
3. Paste `supabase/seed.sql` into the Supabase SQL editor to load the test fixture.
4. Run `npm run test:integration` or `npm start` from `mobile/`.
 
## Stack
 
TypeScript (strict), Expo SDK 57 and Expo Router, NativeWind, Supabase (PostgreSQL, row-level security), Zod, Vitest.
 
## AI-assisted development
 
This project was built with Claude Code as a coding agent. `CLAUDE.md` and the project skills in `.claude/skills/` are the instructions we wrote so the agent would follow the schema rules, the migration workflow and the engine's invariants above. The product decisions and the architecture described here are ours.
 
## Status
 
Discontinued. The repository is kept public as a record of the design and engineering work. It is not maintained. It contains no scraped data: `supabase/seed.sql` is a small hand-written test fixture.
 
