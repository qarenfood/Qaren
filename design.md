# Qaren — Design

Qaren shows which delivery app is running the best offer right now. It is a
**referee**, not a sixth delivery app. Everything below follows from that.

**The one rule: the chrome is quiet, the cover art carries the colour.**
Surfaces are paper and ink. Colour enters through restaurant photography,
platform logos, and illustrated covers — content the user already recognises.
The interface itself uses exactly one accent, and spends it sparingly.

This document is the source of truth for tokens, components and copy. Tokens
live in `mobile/tailwind.config.js`; per `CLAUDE.md` there are **no raw hex
values anywhere else** and no `StyleSheet.create`.

---

## 1. Principles

1. **Never overclaim a saving.** The engine answers `exact`, `up_to`, or
   `unknown` (`OfferSaving` in `mobile/src/lib/compare/types.ts`) and the UI
   renders three visibly different things. "We can't say" and "saves nothing"
   never look alike. A bounded saving never wears the styling of an exact one.
2. **Freshness is content, not chrome.** `last_seen_at` is on every offer card,
   at readable size. An offer seen three weeks ago is a weaker claim than one
   seen this morning, and the design says so.
3. **Look like none of them.** No screen may be mistaken for Talabat, Deliveroo,
   Careem, noon, Keeta or Smiles. Platform brand colour appears only inside that
   platform's own logo chip, never as a surface, header or button fill.
4. **One decision per screen.** Pick a place → read the offers → open the app.
   No dashboards, no basket, no menu. If a screen needs a scroll to state its
   answer, the answer is buried.
5. **Every live offer renders.** `bogo`, `other` and payment-bound offers are
   first-class cards. Uncomputable is a presentation state, not a filter.
6. **Quiet by default, loud once.** At most one emphasised element per screen —
   normally the recommended platform. Everything else is ink on paper.

---

## 2. Colour

### 2.1 Why cobalt

The UAE delivery shelf is already spoken for: Talabat orange, Deliveroo teal,
Careem green, noon yellow, Keeta yellow-red, Smiles purple-magenta. Warm reds
and oranges are the sector's default appetite cue, and every one of them is
taken. Yellow and green are taken. Purple is taken.

**Cobalt** — a deep, saturated blue-indigo — is unclaimed by any UAE delivery
brand, and it means the right thing: neutral, factual, the colour of a scoreboard
rather than a kitchen. It sits under photography of food without competing with
it (blue is the one hue almost absent from food), which is exactly what "let the
cover art carry the colour" needs.

### 2.2 Palette

Light mode. Contrast ratios measured against the surface named.

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `paper` | `#FBFAF9` | App background. Warm-neutral, not white. | — |
| `paper-raised` | `#FFFFFF` | Cards, sheets, the sticky action bar. | — |
| `paper-sunken` | `#F3F2EF` | Input wells, skeletons, image placeholders. | — |
| `ink-900` | `#12131A` | Primary text, headlines, savings figures. | 17.8 on paper |
| `ink-700` | `#3A3E4B` | Body text, offer titles. | 10.2 on paper |
| `ink-500` | `#6B7080` | Meta: freshness, conditions, fees. | 4.7 on paper |
| `ink-200` | `#E6E7EC` | Hairlines, dividers, chip borders. | — |
| `ink-100` | `#F0F0F3` | Pressed state on neutral rows. | — |
| `cobalt-600` | `#2B3BE0` | **The accent.** Primary button, links, selected state. | 7.5 on white |
| `cobalt-700` | `#1F2CB8` | Pressed / active. | 10.0 on white |
| `cobalt-100` | `#DCE0FC` | Selected chip fill, focus ring. | — |
| `cobalt-50` | `#EEF0FE` | Recommended-card tint. Ink-900 on it: 16.3. | — |
| `save-600` | `#0B6B54` | An **exact** saving figure only. | 6.5 on white |
| `warn-600` | `#8A5300` | Stale data, expiring today. | 5.8 on `warn-50` |
| `warn-50` | `#FDF3E2` | Stale pill fill. | — |
| `alert-600` | `#A3260F` | Ends today. Rare by design. | 7.4 on white |

Dark mode (`dark:` variant — the app already renders under it in
`src/app/index.tsx`):

| Token | Hex | Use |
|---|---|---|
| `night` | `#0E0F14` | Background. Not pure black — OLED smear on scroll. |
| `night-raised` | `#171922` | Cards. |
| `night-line` | `#262A36` | Hairlines. |
| `ink-050` | `#F5F6FA` | Primary text (17.7 on `night`). |
| `ink-300` | `#A8ADBD` | Meta text (8.6 on `night`). |
| `cobalt-300` | `#8E96FF` | Accent — `cobalt-600` is unreadable on dark (7.3 on `night`). |
| `save-300` | `#4ED2AC` | Exact saving (10.2). |
| `warn-300` | `#F0B65C` | Stale (10.5). |

### 2.3 Spending rules

- **Cobalt appears at most twice per screen.** Typically: the recommended card's
  tint plus the primary click-out button. A screen of cobalt buttons is a screen
  with no recommendation.
- **`save-600` is reserved for `kind: 'exact'`.** An `up_to` figure is
  `ink-900`; an `unknown` is `ink-500`. Colour is how the eye separates "AED 12"
  from "up to AED 12" before it reads the words.
- **Colour is never the only signal.** Stale carries a word ("Last seen 3 weeks
  ago"), not just amber. Recommended carries a label, not just a tint.
- **Platform colour is data, not theme.** The app stores no platform brand hex.
  Logos come from `platforms.logo_url` and render inside a neutral chip
  (§6.7). If a brand colour is ever genuinely needed, it belongs in the
  `platforms` table with the rest of the platform's identity — never in
  `tailwind.config.js`.

---

## 3. Typography

Display face: **Spline Sans** (already stubbed as `--font-display` in
`mobile/src/global.css`), falling back to the system stack. Arabic: **IBM Plex
Sans Arabic**, matched on x-height. One family; weight and size do the work.

| Style | Size/Line | Weight | Use |
|---|---|---|---|
| `display` | 30 / 34, -0.2 | 600 | Screen title over the cover. |
| `title` | 22 / 28, -0.2 | 600 | Restaurant name, sheet titles. |
| `headline` | 17 / 22 | 600 | Offer headline, platform name. |
| `amount` | 20 / 24 | 600, **tabular** | Savings figures, fees. |
| `body` | 15 / 21 | 400 | Terms, descriptions. |
| `callout` | 15 / 20 | 500 | Buttons, row labels. |
| `meta` | 13 / 18 | 400 | Freshness, conditions, min spend. |
| `micro` | 11 / 14, +0.6 | 600, uppercase | Section eyebrows, "RECOMMENDED". |
| `code` | 15 / 20 | 500, monospace | Promo codes (`offers.code`) only. |

Rules:

- **All money and all percentages use tabular figures.** Columns of savings that
  jitter between platforms read as unreliable.
- Format at render, never in state: fils → `AED 12.50`, and drop `.00` (`AED 12`).
  Basis points → `25% off`. Per `CLAUDE.md`, storage stays integer.
- Titles never truncate mid-number. Restaurant names may ellipsize at two lines;
  savings figures never ellipsize.
- Respect Dynamic Type. Cards grow vertically; the savings figure and the
  click-out button never shrink.

---

## 4. Space, shape, elevation

- **4pt grid.** Screen gutter 20. Card padding 16. Gap between cards 10. Gap
  between platform sections 28.
- **Radii:** cover shoulder 28, card 20, button 14, chip 8, pill 999.
- **Hairlines, not shadows.** `ink-200` at 1px separates everything in light
  mode; `night-line` in dark. The only shadow in the app is under the sticky
  click-out bar, and only when content scrolls beneath it.
- **Touch targets ≥ 44pt**, including the freshness pill if it is tappable.
- The cover art meets the content with a 28pt rounded shoulder that overlaps the
  art by 28pt — the content sheet sits *on top of* the cover, as in the
  reference screens.

---

## 5. Screens

Three screens, per `CLAUDE.md`: pick a place, read the offers, leave for the
platform.

### 5.1 Home — pick a place

```
┌──────────────────────────────┐
│  ▓▓ cover art (illustrated)  │   Full-bleed, 200pt, colour lives here.
│  ▓▓  "Offers live now"       │   Display type sits on the art.
├─────╮  rounded 28 shoulder ╭─┤
│  🔎  Search restaurants      │   paper-sunken well, no border.
│                              │
│  BROWSE BY APP               │   micro eyebrow, ink-500.
│  ( t )( K )( d )( n )( c )( s)│  Logo chips, horizontal scroll.
│                              │
│  NEAR YOU                    │
│  ┌──────────────────────────┐│
│  │ [img] Al Mallah          ││   Restaurant row: thumb 56,
│  │       Lebanese · 3 apps  ││   name (headline), meta line,
│  │       Best: AED 12 off ›││   best exact saving if any.
│  └──────────────────────────┘│
└──────────────────────────────┘
```

The row's third line is the only place a number appears; it shows the best
**exact** saving across platforms, or "5 offers live" when nothing is computable.

### 5.2 Restaurant — the offers

The core screen. Grouped by platform, recommended platform first, ineligible
platforms last and collapsed.

```
┌──────────────────────────────┐
│  ▓▓ restaurant photo + scrim │
│  ‹                           │
│  Al Mallah                   │
│  Lebanese · Al Nahyan        │
├─────╮                      ╭─┤
│ ┌──────────────────────────┐ │  cobalt-50 tint, 1px cobalt-100.
│ │ RECOMMENDED              │ │  micro, cobalt-600.
│ │ ( t ) Talabat            │ │
│ │ Saves AED 12             │ │  amount, save-600.
│ │ 25% off up to AED 12     │ │  headline, ink-900.
│ │ + free delivery          │ │
│ │ Seen 2 hours ago         │ │  meta, ink-500.
│ │ [ Open Talabat        → ]│ │  cobalt-600 button.
│ └──────────────────────────┘ │
│                              │
│ ( d ) Deliveroo   AED 6      │  Platform section header.
│ ┌──────────────────────────┐ │
│ │ Free delivery            │ │  Offer card (§6.1).
│ │ Saves AED 6              │ │
│ │ ⓘ First order only       │ │
│ │ Seen yesterday           │ │
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ 20% off                  │ │
│ │ Saving depends on payment│ │  unknown → ink-500, no figure.
│ │ ⓘ Visa only              │ │
│ │ ⚠ Last seen 3 weeks ago  │ │  warn pill.
│ │            [ Open ›]     │ │
│ └──────────────────────────┘ │
│                              │
│ ( K ) Keeta — not available  │  Ineligible: collapsed, ink-500.
└──────────────────────────────┘
```

Ordering within a platform: exact savings (descending), then `up_to`, then
`unknown`. Never re-sort by freshness — the freshest offer is not the best one.

### 5.3 Platform — everything live on one app

Same offer cards, grouped by restaurant, plus platform-wide offers
(`offers.listing_id is null`) pinned to the top under an "Across the whole app"
eyebrow. A restaurant's list is the union of both; this screen makes the
platform-wide half legible on its own.

### 5.4 States that are not errors

- **No live offers anywhere** — `compare()` returning `recommended: null` is a
  real answer. Illustrated empty state: "No live offers here right now. Last
  checked 4 hours ago." Never an error colour, never a retry button as the hero.
- **Data too old to trust** (oldest observation > 14 days): the list renders in
  full with a banner above it. We show what we know and date it; we never hide.
- **Loading**: skeletons in `paper-sunken` matching final card height. No
  spinners over content.

---

## 6. Components

### 6.1 OfferCard

One card per `DisplayOffer`. Fixed slot order — the eye should find freshness in
the same place on every card.

```
headline    ← offers.title, or formatted from type + value
saving      ← §6.2
conditions  ← §6.3, chips, wraps to 2 lines max
code        ← code style, long-press to copy, only if offers.code
freshness   ← §6.4, always last, always present
```

The card does **no arithmetic**. Every number comes from the engine; a component
recomputing a saving is a second implementation that will drift.

Headline copy by `type`:

| Type | Headline |
|---|---|
| `percent_off` | `25% off` (+ `, up to AED 12` when capped) |
| `flat_off` | `AED 20 off` |
| `free_delivery` | `Free delivery` |
| `bogo` / `other` | `offers.title` verbatim — required, or the card is blank |

### 6.2 SavingLine

The honesty surface. Three states, three treatments:

| `saving.kind` | Copy | Style |
|---|---|---|
| `exact` | `Saves AED 6` | `amount`, `save-600` |
| `up_to` | `Saves up to AED 12` | `amount`, `ink-900` |
| `unknown` / `payment_bound` | `Saving depends on how you pay` | `meta`, `ink-500` |
| `unknown` / `not_modelled` | `Saving depends on your order` | `meta`, `ink-500` |
| `unknown` / `no_order_value` | `Saving depends on your order` | `meta`, `ink-500` |

Never render `AED 0` for an unknown. Never render a green figure for `up_to`.

### 6.3 ConditionChips

`OfferConditions`, shown and never enforced. Neutral chips: `ink-100` fill,
`ink-700` text, no border.

- `minSpendFils` → `Min. AED 50`
- `firstOrderOnly` → `First order only`
- `paymentMethodBound` → `Visa only`

These are facts about the offer, not warnings. They never take `warn` colour —
that channel belongs to staleness alone.

### 6.4 FreshnessStamp

Derived from `lastSeenAt`. Present on every offer card, no exceptions.

| Age | Copy | Style |
|---|---|---|
| < 6h | `Seen just now` | `meta`, `ink-500` |
| < 24h | `Seen 5 hours ago` | `meta`, `ink-500` |
| < 48h | `Seen yesterday` | `meta`, `ink-500` |
| < 14d | `Seen 9 days ago` | `meta`, `ink-500` |
| ≥ 14d | `⚠ Last seen 3 weeks ago` | `meta`, `warn-600` on `warn-50` pill |
| `null` | `Freshness unknown` | `meta`, `ink-500` |

Separately, from `endsAt`: `Ends today` in `alert-600`. `ends_at` is the
platform's claim and `is_live` is the fact — the card can carry both lines, and
neither substitutes for the other.

### 6.5 RecommendedCard

The one loud element. `cobalt-50` fill, `cobalt-100` hairline, `RECOMMENDED`
eyebrow in `cobalt-600`, and the primary click-out inside it. When
`savingsVsDefaultFils` is non-null and positive, a second line: `AED 8 more than
Deliveroo`. When `recommended` is null this component does not render at all —
no "recommended" card that recommends nothing.

### 6.6 ClickOutButton

`cobalt-600` fill, white `callout` text, radius 14, full width inside a card,
label `Open Talabat →`. Per `CLAUDE.md`, the `click_outs` row is written
**before** the deep link fires; the button's pressed state must not wait on
navigation. Pressed = `cobalt-700`, 120ms.

### 6.7 PlatformChip

28pt (list) or 20pt (inline) rounded square, `paper-raised` fill, `ink-200`
hairline, logo inset 4pt, never tinted, never full-bleed brand colour. Beside it,
the platform name in `headline` `ink-900`. This is the only place a platform's
own colours appear, and it is small on purpose.

### 6.8 CoverArt

The one loud surface, and the only place a third colour is allowed.

- **Illustrated covers** (home, platform, empty states): flat vector, 2–3 colours
  plus ink, warm palette welcome — this is where appetite lives. Same
  illustration system across the app; no stock 3D renders.
- **Photography** (restaurant headers): full-bleed, 200pt, with a bottom-up scrim
  from `ink-900` at 70% to transparent so display type clears 4.5:1 over any
  image. Never sample the photo for an accent colour — the accent is always
  cobalt.
- On scroll the cover collapses to a 56pt bar in `paper-raised` with the
  restaurant name in `headline`; the art does not persist behind the content.

---

## 7. Voice

Short, factual, never salesy. The product's asset is that its numbers are
trustworthy.

- Say `Saves AED 12`, not `Save big!`
- Say `Saving depends on your order`, not `Discount applies`
- Say `Seen 3 hours ago`, not `Verified`
- Say `Not available on Keeta`, not `Unavailable ✗`
- Never `cheapest`, `best price`, or `lowest total` — Qaren does not compare
  prices, and the word will be read as a promise it cannot keep.
- Never present an offer without its age.

---

## 8. Motion

- Durations 120–220ms. Standard easing in, decelerate out. No spring overshoot
  and no bounce — this is a reference tool.
- Cards fade+rise 8pt on first appearance, staggered 30ms, once per mount only.
- Freshness pills and savings figures never animate. A number that counts up
  reads as a slot machine.
- Honour `prefers-reduced-motion` / `AccessibilityInfo.isReduceMotionEnabled`:
  crossfade only.

---

## 9. Accessibility & RTL

- 4.5:1 minimum for all text; the palette in §2.2 is measured and meets it.
- Every state has a word, not just a colour or icon.
- 44pt minimum targets; card taps expose the platform name and saving in one
  accessibility label: `Talabat, 25% off up to 12 dirhams, seen 2 hours ago`.
- **RTL is a launch requirement, not a later port.** Use logical properties
  (`ps-`/`pe-`, `text-start`) — never `pl-`/`pr-`. Arrows flip; logos and the
  savings figure do not. Test with `I18nManager.forceRTL` before shipping any
  screen.

---

## 10. Tokens

Drop into `mobile/tailwind.config.js` under `theme.extend`. Per `CLAUDE.md`,
this file is the only place hex values may appear.

```js
extend: {
  colors: {
    paper:   { DEFAULT: '#FBFAF9', raised: '#FFFFFF', sunken: '#F3F2EF' },
    night:   { DEFAULT: '#0E0F14', raised: '#171922', line: '#262A36' },
    ink:     { 900: '#12131A', 700: '#3A3E4B', 500: '#6B7080',
               300: '#A8ADBD', 200: '#E6E7EC', 100: '#F0F0F3', 50: '#F5F6FA' },
    cobalt:  { 700: '#1F2CB8', 600: '#2B3BE0', 300: '#8E96FF',
               100: '#DCE0FC', 50: '#EEF0FE' },
    save:    { 600: '#0B6B54', 300: '#4ED2AC' },
    warn:    { 600: '#8A5300', 300: '#F0B65C', 50: '#FDF3E2' },
    alert:   { 600: '#A3260F' },
  },
  fontFamily: {
    sans: ['Spline Sans', 'system-ui', 'sans-serif'],
    mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
  },
  fontSize: {
    micro:    ['11px', { lineHeight: '14px', letterSpacing: '0.6px' }],
    meta:     ['13px', { lineHeight: '18px' }],
    body:     ['15px', { lineHeight: '21px' }],
    headline: ['17px', { lineHeight: '22px' }],
    amount:   ['20px', { lineHeight: '24px' }],
    title:    ['22px', { lineHeight: '28px', letterSpacing: '-0.2px' }],
    display:  ['30px', { lineHeight: '34px', letterSpacing: '-0.2px' }],
  },
  borderRadius: { chip: '8px', btn: '14px', card: '20px', cover: '28px' },
  spacing: { gutter: '20px', card: '16px', stack: '10px', section: '28px' },
}
```

Semantic pairs, so a component never has to think about mode:

| Role | Light | Dark |
|---|---|---|
| Background | `bg-paper` | `dark:bg-night` |
| Card | `bg-paper-raised` | `dark:bg-night-raised` |
| Hairline | `border-ink-200` | `dark:border-night-line` |
| Primary text | `text-ink-900` | `dark:text-ink-50` |
| Meta text | `text-ink-500` | `dark:text-ink-300` |
| Accent | `text-cobalt-600` | `dark:text-cobalt-300` |
| Exact saving | `text-save-600` | `dark:text-save-300` |
| Stale | `text-warn-600 bg-warn-50` | `dark:text-warn-300 dark:bg-night-raised` |

---

## 11. Anti-patterns

- Tinting a screen, header or button with a platform's brand colour.
- A green figure next to an `up_to` or `unknown` saving.
- An offer card without a freshness line.
- Hiding an offer because its saving is not computable — every live offer renders.
- Summing an `up_to` into a total. Only `exact` savings add up.
- Filtering offers by `min_spend_fils` or `first_order_only`. They are shown,
  never enforced.
- More than one cobalt-filled element on screen.
- Any word implying price comparison: cheapest, lowest, best price, total.
- `pl-`/`pr-` instead of `ps-`/`pe-`.
- A hex value outside `tailwind.config.js`.

---

## 12. Open question

`CLAUDE.md` is internally inconsistent about order value: the Product section
says the user gives an approximate order value, while the Conventions section
and the engine say there is none (`OfferSaving` even carries a
`no_order_value` reason). The screens above are designed for the **engine's**
truth — no order value is collected.

If it returns, it enters as an optional refinement, never a gate: a chip in the
restaurant header (`About AED 80 ›`) opening a sheet with a numeric pad. Every
screen must still be complete and useful with it unset, which is how they are
specified here.
