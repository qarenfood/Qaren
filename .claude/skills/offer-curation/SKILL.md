---
name: offer-curation
description: Use when adding, changing, or retiring a Qaren offer — writing `offers` and `offer_observations` rows in Supabase Studio, choosing type/value/title/cap correctly, or working out why a curated offer is not showing up in the app.
---

# Curating offers

Offers are the product. Everything the app shows comes from two tables — `offers` (the terms)
and `offer_observations` (whether we still see it) — read through the `current_offers` view.

Curation happens **in the Supabase Studio SQL editor**, on `service_role`. That is deliberate:
the catalogue tables have no insert policies, so nothing curated can be written by the app.
Schema changes are the opposite — those are migrations only, never Studio. See the
`supabase-migration` skill.

## The two rules that cause every real problem

**1. Terms are identity.** If an offer's value, minimum spend, cap, code or conditions change,
that is a **new `offers` row**. Never an `update`. `comparisons.recommended_offer_id` points at
the offer that won a past comparison, and it only stays truthful because offer rows never
change underneath it. Editing a row rewrites history that has already been reported on.

**2. The observation row is not optional.** `current_offers` is a lateral join onto the newest
`offer_observations` row, filtered on `is_live`. An `offers` row with **zero** observations
does not appear in the view at all — no error, no warning, it simply is not there. This is the
most common curation mistake by a wide margin, and `supabase/seed.sql` §7 is annotated
"NOT OPTIONAL" for exactly this reason.

Every insert into `offers` is followed by an insert into `offer_observations`. Always.

## Field by field

| Column | Rule |
| --- | --- |
| `platform_id` | Required. Join on `platforms.slug`, don't paste UUIDs. |
| `listing_id` | `null` = platform-wide, set = scoped to one restaurant×platform. A restaurant's offer list is the **union** of both. |
| `type` | One of `percent_off`, `flat_off`, `free_delivery`, `bogo`, `other` (checked constraint). |
| `value` | **bps** for `percent_off` (`2000` = 20%), **fils** for `flat_off` (`1500` = 15 AED). `null` for the other three. |
| `max_discount_fils` | The cap on a percentage, in fils. **Nearly every real percent offer has one.** Omitting it makes the app overstate the discount. `null` means genuinely uncapped, not "didn't check". |
| `min_spend_fils` | Shown to the user, never enforced. |
| `title` | Leave `null` for `percent_off` / `flat_off` / `free_delivery` — the app formats those from type + value. **Effectively required for `bogo` and `other`**, which have nothing to derive a headline from and render blank without it. |
| `first_order_only` | Shown, never enforced — nothing records whether this is the user's first order. |
| `payment_method_bound` | e.g. `'Visa'`. Surfaced like any other offer, and **never computed** — whether it applies depends on how the user pays, which the schema does not know. |
| `code` | Promo code, if the offer needs one typed in. |
| `terms_text` / `terms_url` | Record the terms, not just the headline number. This is what makes a curated offer auditable later. |
| `ends_at` | The expiry the platform **published**. `null` = none published, which is the common case and is *not* "runs forever". |
| `source` | Where it was seen. **Never `'qaren:fixture'`** on a curated row — see the warning below. |

### `ends_at` is a claim; `is_live` is a fact

An offer can outlive its printed date, or vanish weeks before it. `current_offers` requires
both — still observed live, **and** not past `ends_at` — so an expired offer leaves the view on
its own. Keep both signals. Neither replaces the other, and filling in a guessed `ends_at`
because the platform showed a countdown is how a live offer disappears early.

### Never write `source = 'qaren:fixture'`

That marker is what lets `supabase/seed.sql` delete and rebuild **its own** rows without ever
touching curated data (`delete from offers where source = 'qaren:fixture'`). A curated row
carrying it gets destroyed the next time anyone re-applies the fixture. Same for
`restaurants.notes`.

## Templates

Run in the Studio SQL editor. Each block is one offer plus its observation, wrapped so a
mistake rolls back rather than half-lands.

### A capped percentage, scoped to one restaurant

```sql
begin;

with new_offer as (
  insert into offers (
    platform_id, listing_id, type, value, min_spend_fils, max_discount_fils,
    first_order_only, terms_text, terms_url, source
  )
  select p.id, l.id, 'percent_off', 2000, 5000, 2000,
         false,
         '20% off orders over 50 AED. Max discount 20 AED.',
         'https://…',
         'talabat-app 2026-08-20'
  from listings l
  join platforms   p on p.id = l.platform_id
  join restaurants r on r.id = l.restaurant_id
  where p.slug = 'talabat' and r.name = '<Restaurant name>'
  returning id
)
insert into offer_observations (offer_id, is_live, captured_by)
select id, true, '<your name>' from new_offer;

commit;
```

### A platform-wide flat discount

`listing_id` is `null`; there is no listing to join through, so select straight from
`platforms`.

```sql
begin;

with new_offer as (
  insert into offers (
    platform_id, listing_id, type, value, min_spend_fils,
    terms_text, source
  )
  select p.id, null, 'flat_off', 1500, 7500,
         '15 AED off orders over 75 AED, sitewide.',
         'deliveroo-app 2026-08-20'
  from platforms p
  where p.slug = 'deliveroo'
  returning id
)
insert into offer_observations (offer_id, is_live, captured_by)
select id, true, '<your name>' from new_offer;

commit;
```

### A bogo — note the `title`

```sql
insert into offers (
  platform_id, listing_id, type, title, terms_text, source
)
select p.id, l.id, 'bogo',
       'Buy one, get one free',
       'Buy any wrap and get a second of equal or lower value free.',
       'keeta-app 2026-08-20'
from listings l
join platforms   p on p.id = l.platform_id
join restaurants r on r.id = l.restaurant_id
where p.slug = 'keeta' and r.name = '<Restaurant name>';
```

Without the `title` this card renders blank. `bogo` and `other` have no value to format.

### Re-observing an offer that is still live

Freshness is user-visible — `current_offers.last_seen_at` is how the app says "seen this
morning" rather than "seen three weeks ago". Re-observing is an insert, not an update:

```sql
insert into offer_observations (offer_id, is_live, captured_by)
values ('<offer uuid>', true, '<your name>');
```

### Retiring an offer

Not a delete, not an update to `offers`. A new observation saying we looked and it was gone:

```sql
insert into offer_observations (offer_id, is_live, captured_by, note)
values ('<offer uuid>', false, '<your name>', 'No longer listed on the app.');
```

The offer leaves `current_offers` immediately, and the history of it having existed survives.

## What the app does with what you write

Curation decisions are better when you know how they land. The engine is
`mobile/src/lib/compare/`, and the rule lives in one place — `savingFor` in `modifiers.ts`:

- **Exact**: `flat_off` (the offer states the amount) and `free_delivery` (the delivery fee is
  known from `current_listings`).
- **Bounded** (`up_to`): a **capped** `percent_off` — the cap is the only honest number
  available without an order value.
- **Unknown**: an uncapped `percent_off`, `bogo`, `other`, and **anything**
  `payment_method_bound`.

Only **exact** savings are summed; adding a bound would overstate the total, the one direction
of error this product cannot afford. So `max_discount_fils` is the difference between an offer
that shows a number and one that shows only its terms.

The adapter (`mobile/src/lib/queries/candidate-mapping.ts`) adds two rules worth knowing:

- A platform missing `delivery_fee_fils` or `service_fee_bps` on its latest
  `listing_observations` row is **excluded from ranking** — but its offers are still listed.
  "We can't compute the saving" is not "we can't show the offer".
- Offers are narrowed to the listing client-side, because `current_offers` is keyed on
  `platform_id` only. Both listing-scoped and platform-wide rows come through.

## "My offer isn't showing" — checklist, in order

1. **No observation row.** By far the most likely. `select count(*) from offer_observations
   where offer_id = '…'`. Zero means invisible.
2. **Latest observation has `is_live = false`.** The newest row wins, not the first.
3. **`ends_at` has passed.** `current_offers` filters it out even while observed live.
4. **Wrong `listing_id`.** Scoped to a different restaurant's listing on the same platform, or
   scoped when it should have been `null`.
5. **Wrong `platform_id` for the listing.** `offers.platform_id` and
   `listings.platform_id` must agree; nothing in the schema enforces it.
6. **The platform's listing is unavailable** (`listing_observations.is_available = false`) —
   the only thing that removes a platform from the comparison entirely.
7. **A schema column that never reached the view.** If the offer shows but a *field* is
   missing, the column is probably not in `current_offers`. Go to `supabase-migration`.

Check 1 and 2 with:

```sql
select o.id, o.type, o.title, o.value, o.ends_at, co.last_seen_at
from offers o
left join current_offers co on co.id = o.id
where o.platform_id = (select id from platforms where slug = '<slug>')
order by o.created_at desc
limit 20;
```

A row with a null `last_seen_at` is in `offers` but not in the view — that is the whole
diagnosis in one column.

## After curating

`npm run test:integration` from `mobile/` asserts the **seeded fixture's** offer set. If you
curated real data it should still pass; if you edited the fixture it is *supposed* to fail
until the assertions are updated. See the `verify` skill.
