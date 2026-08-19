import { beforeAll, describe, expect, it } from 'vitest';

import { compare } from '@/lib/compare';
import { supabase } from '@/lib/supabase';

import { buildCandidates } from './build-candidates';

/**
 * The first evidence that the engine and the database agree.
 *
 * Everything else in the suite is offline and deterministic: the engine against
 * fictional numbers chosen for legibility, the mapper against hand-written
 * rows. Neither proves the two halves fit together over real data, which is
 * exactly the gap this file closes.
 *
 * Run with `npm run test:integration`. It is excluded from `npm run test`
 * because it needs network and credentials.
 *
 * IT IS SUPPOSED TO FAIL when the seeded catalogue changes. That is not
 * brittleness — it is the drift detector for the offer set the offline tests
 * deliberately do not track.
 *
 * The fixture carries one offer per case the app has to render:
 *
 *   talabat    percent_off  2000bps, min 5000, cap 2000   listing-scoped
 *   talabat    flat_off     1500 fils, min 3000           PLATFORM-WIDE
 *   keeta      bogo         titled, no arithmetic         listing-scoped
 *   deliveroo  free_delivery min 4000, first-order-only   listing-scoped
 *   deliveroo  percent_off  1500bps, cap 3000, Visa-bound listing-scoped
 */

const RESTAURANT = 'Al Mallah';

let restaurantId: string;

beforeAll(async () => {
  const { data: restaurant, error } = await supabase
    .from('restaurants')
    .select('id')
    .eq('name', RESTAURANT)
    .maybeSingle();

  if (error) throw new Error(`restaurant lookup failed: ${error.message}`);
  if (restaurant === null) throw new Error(`no restaurant named ${RESTAURANT} — is it seeded?`);
  restaurantId = restaurant.id;
});

async function load() {
  const result = await buildCandidates(supabase, { restaurantId, userId: null });
  expect(result.error).toBeNull();
  return result;
}

describe('buildCandidates + compare against live data', () => {
  it('covers all three seeded platforms with no data gaps', async () => {
    const { candidates, excluded, warnings } = await load();

    expect(excluded).toEqual([]);
    expect(warnings).toEqual([]);
    expect(candidates.map((c) => c.platformSlug).sort()).toEqual([
      'deliveroo',
      'keeta',
      'talabat',
    ]);
  });

  it('surfaces the seeded offer set for each platform', async () => {
    const { candidates } = await load();

    const byPlatform = Object.fromEntries(
      candidates.map((c) => [c.platformSlug, c.offers.map((o) => o.type).sort()]),
    );

    // Talabat gets two: its own percentage AND the platform-wide flat discount.
    // A restaurant's offer list is the union of listing-scoped and
    // platform-wide, and this is the assertion that proves the union happens.
    expect(byPlatform).toEqual({
      talabat: ['flat_off', 'percent_off'],
      keeta: ['bogo'],
      deliveroo: ['free_delivery', 'percent_off'],
    });
  });

  it('values each offer to the precision the data supports', async () => {
    const { candidates } = await load();
    const result = compare({ candidates, defaultPlatformId: null });

    const savings = Object.fromEntries(
      result.ranked.map((p) => [p.platformSlug, p.bestSavingFils]),
    );

    // Talabat: the capped 20% is only a bound and cannot be summed, so its
    // total comes from the flat 15 AED alone.
    // Deliveroo: free delivery is worth exactly the seeded 1300 delivery fee.
    // Keeta: a bogo and nothing else — null, meaning "cannot say", not zero.
    expect(savings).toEqual({ talabat: 1500, deliveroo: 1300, keeta: null });
    expect(result.ranked.map((p) => p.platformSlug)).toEqual([
      'talabat',
      'deliveroo',
      'keeta',
    ]);
    expect(result.recommended?.platformSlug).toBe('talabat');
  });

  it('reports a capped percentage as a bound and an uncomputable one as unknown', async () => {
    const { candidates } = await load();

    const talabat = candidates.find((c) => c.platformSlug === 'talabat');
    const percent = talabat?.offers.find((o) => o.type === 'percent_off');
    expect(percent?.saving).toEqual({ kind: 'up_to', fils: 2000 });
    expect(percent?.conditions.minSpendFils).toBe(5000);

    const keeta = candidates.find((c) => c.platformSlug === 'keeta');
    expect(keeta?.offers[0]?.saving).toEqual({ kind: 'unknown', reason: 'not_modelled' });
    // bogo has no value to derive a headline from — without offers.title this
    // card renders blank, which is why the column exists.
    expect(keeta?.offers[0]?.title).toBe('Buy one, get one free');
    expect(keeta?.offerModifiers).toEqual([]);
  });

  it('surfaces the card-bound offer in full but never computes it', async () => {
    const { candidates } = await load();
    const deliveroo = candidates.find((c) => c.platformSlug === 'deliveroo');

    const visa = deliveroo?.offers.find((o) => o.conditions.paymentMethodBound !== null);
    expect(visa?.conditions.paymentMethodBound).toBe('Visa');
    expect(visa?.saving).toEqual({ kind: 'unknown', reason: 'payment_bound' });

    // Only free_delivery is modelled; the Visa percentage never becomes one.
    expect(deliveroo?.offerModifiers.map((m) => m.kind)).toEqual(['free_delivery']);
  });

  it('carries conditions and freshness through the view, the mapper and the engine', async () => {
    const { candidates } = await load();
    const deliveroo = candidates.find((c) => c.platformSlug === 'deliveroo');
    const freeDelivery = deliveroo?.offers.find((o) => o.type === 'free_delivery');

    // First-order-only used to hide this offer entirely: nothing records whether
    // this is a first order, the old engine defaulted that to false, and the
    // offer silently vanished. Now it is shown with the condition attached.
    expect(freeDelivery?.conditions).toEqual({
      minSpendFils: 4000,
      firstOrderOnly: true,
      paymentMethodBound: null,
    });
    // The freshness signal the user sees. Null would mean the offer reached the
    // app with no sighting behind it, which current_offers should make impossible.
    expect(freeDelivery?.lastSeenAt).not.toBeNull();
    expect(freeDelivery?.endsAt).toBeNull();
  });
});
