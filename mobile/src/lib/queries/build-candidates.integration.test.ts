import { beforeAll, describe, expect, it } from 'vitest';

import { compare } from '@/lib/compare';
import { supabase } from '@/lib/supabase';

import { buildCandidates } from './build-candidates';

/**
 * The first evidence that the engine and the database agree.
 *
 * Everything else in the suite is offline and deterministic: the engine is
 * tested against fictional numbers chosen for legibility, and the mapper
 * against hand-written rows. Neither proves the two halves fit together over
 * real data, which is exactly the gap this file closes.
 *
 * Run with `npm run test:integration`. It is excluded from `npm run test`
 * because it needs network and credentials.
 *
 * IT IS SUPPOSED TO FAIL when the seeded catalogue changes. That is not
 * brittleness — it is the drift detector for numbers the offline tests
 * deliberately stopped tracking.
 */

const RESTAURANT = 'Al Mallah';
const CHICKEN = 'chicken-shawarma-wrap';
const HUMMUS = 'hummus-regular';
const JUICE = 'fresh-juice-cocktail';

let restaurantId: string;
let itemIds: Record<string, string>;

beforeAll(async () => {
  const { data: restaurant, error: restaurantError } = await supabase
    .from('restaurants')
    .select('id')
    .eq('name', RESTAURANT)
    .maybeSingle();

  if (restaurantError) throw new Error(`restaurant lookup failed: ${restaurantError.message}`);
  if (restaurant === null) throw new Error(`no restaurant named ${RESTAURANT} — is it seeded?`);
  restaurantId = restaurant.id;

  // Look ids up by canonical_key rather than hardcoding UUIDs, so re-seeding a
  // database does not silently invalidate this file.
  const { data: items, error: itemsError } = await supabase
    .from('items')
    .select('id, canonical_key')
    .eq('restaurant_id', restaurantId);

  if (itemsError) throw new Error(`item lookup failed: ${itemsError.message}`);
  itemIds = Object.fromEntries((items ?? []).map((i) => [i.canonical_key, i.id]));
});

describe('buildCandidates + compare against live data', () => {
  it('quotes all three seeded platforms with no data gaps', async () => {
    const result = await buildCandidates(supabase, {
      restaurantId,
      itemIds: [itemIds[CHICKEN], itemIds[HUMMUS]],
      userId: null,
    });

    expect(result.error).toBeNull();
    expect(result.excluded).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.candidates.map((c) => c.platformSlug).sort()).toEqual([
      'deliveroo',
      'keeta',
      'talabat',
    ]);
  });

  it('reproduces the expected totals for 2x chicken shawarma + 1x hummus', async () => {
    const { candidates, error } = await buildCandidates(supabase, {
      restaurantId,
      itemIds: [itemIds[CHICKEN], itemIds[HUMMUS]],
      userId: null,
    });
    expect(error).toBeNull();

    const result = compare({
      basket: [
        { itemId: itemIds[CHICKEN], qty: 2 },
        { itemId: itemIds[HUMMUS], qty: 1 },
      ],
      candidates,
      defaultPlatformId:
        candidates.find((c) => c.platformSlug === 'talabat')?.platformId ?? null,
      isFirstOrder: false,
    });

    expect(result.ranked.map((q) => [q.platformSlug, q.totalFils])).toEqual([
      ['keeta', 4800],
      ['talabat', 5670],
      ['deliveroo', 6276],
    ]);
    expect(result.recommended?.platformSlug).toBe('keeta');
    expect(result.savingsVsDefaultFils).toBe(870);
  });

  it('does not fire either seeded offer on this basket', async () => {
    const { candidates } = await buildCandidates(supabase, {
      restaurantId,
      itemIds: [itemIds[CHICKEN], itemIds[HUMMUS]],
      userId: null,
    });

    const result = compare({
      basket: [
        { itemId: itemIds[CHICKEN], qty: 2 },
        { itemId: itemIds[HUMMUS], qty: 1 },
      ],
      candidates,
      defaultPlatformId: null,
      isFirstOrder: false,
    });

    // Talabat's 20% needs a 5000-fil subtotal and this basket is 4400 there.
    // Deliveroo's free delivery is first-order-only and isFirstOrder is false.
    for (const quote of result.ranked) {
      expect(quote.discountFils).toBe(0);
      expect(quote.appliedModifiers).toEqual([]);
    }
  });

  it("respects Talabat's capped discount once the basket clears its minimum spend", async () => {
    const ids = [itemIds[CHICKEN], itemIds[HUMMUS], itemIds[JUICE]];
    const { candidates } = await buildCandidates(supabase, {
      restaurantId,
      itemIds: ids,
      userId: null,
    });

    const result = compare({
      basket: [
        { itemId: itemIds[CHICKEN], qty: 2 },
        { itemId: itemIds[HUMMUS], qty: 1 },
        { itemId: itemIds[JUICE], qty: 1 },
      ],
      candidates,
      defaultPlatformId: null,
      isFirstOrder: false,
    });

    const talabat = result.ranked.find((q) => q.platformSlug === 'talabat');
    // Subtotal 6600 clears the 5000 minimum. 20% is 1320, under the 2000 cap.
    expect(talabat?.itemSubtotalFils).toBe(6600);
    expect(talabat?.discountFils).toBe(1320);

    // Deliveroo does not carry the juice — the seeded null, arriving through
    // the view, the mapper and the engine intact.
    expect(result.ineligible.find((i) => i.platformSlug === 'deliveroo')?.because).toEqual({
      kind: 'item_not_carried',
      itemId: itemIds[JUICE],
    });
  });
});
