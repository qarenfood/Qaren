import type {
  Fils,
  Modifier,
  PlatformCandidate,
  PlatformFees,
  SubscriptionOffer,
} from './types';

/**
 * Test data builders.
 *
 * Every builder takes `Partial<T>` overrides on top of a default, so a test
 * shows only the fields it varies. Written as literals instead, each test would
 * carry a dozen irrelevant numbers and a reader could not tell which one the
 * test is about.
 *
 * DELIBERATELY FICTIONAL. These are not the real platforms or the seeded
 * catalogue. Unit tests here verify arithmetic, and the numbers are chosen so a
 * reader can confirm an expected total in their head — prices and fees in round
 * hundreds, a 10% service fee. Pinning them to curated business data made the
 * tests both fragile (Studio edits drift silently) and harder to read (nobody
 * can verify 5670 by eye).
 *
 * Checking the engine against real catalogue rows is a different question,
 * belonging to an integration test through the adapter. It is not covered here.
 */

export const CAPTURED_AT = '2026-01-01T00:00:00.000Z';

export const ITEMS = {
  a: 'item-a',
  b: 'item-b',
  c: 'item-c',
} as const;

/**
 * 10% service fee and round fees, so totals are mentally checkable:
 * a 1000-fil subtotal costs 1000 + 100 + 500 = 1600 all-in.
 */
export function fees(over: Partial<PlatformFees> = {}): PlatformFees {
  return {
    deliveryFeeFils: 500,
    serviceFeeBps: 1000,
    minOrderFils: 0,
    smallOrderFeeFils: 0,
    smallOrderThresholdFils: 0,
    ...over,
  };
}

export function candidate(over: Partial<PlatformCandidate> = {}): PlatformCandidate {
  return {
    platformId: 'p-alpha',
    platformSlug: 'alpha',
    sortOrder: 1,
    listingAvailable: true,
    fees: fees(),
    prices: new Map(),
    offerModifiers: [],
    unmodelledOffers: [],
    heldSubscriptions: [],
    availableSubscriptions: [],
    capturedAts: [CAPTURED_AT],
    ...over,
  };
}

/**
 * A platform with a price list, named after its slug.
 * `platform('alpha', { a: 1000 })` reads as one fact, not eight.
 */
export function platform(
  slug: string,
  prices: Partial<Record<keyof typeof ITEMS, Fils | null>>,
  over: Partial<PlatformCandidate> = {},
): PlatformCandidate {
  return candidate({
    platformId: `p-${slug}`,
    platformSlug: slug,
    prices: new Map(
      Object.entries(prices).map(([key, value]) => [
        ITEMS[key as keyof typeof ITEMS],
        value ?? null,
      ]),
    ),
    ...over,
  });
}

export function subscription(over: Partial<SubscriptionOffer> = {}): SubscriptionOffer {
  return {
    subscriptionId: 'sub-plus',
    name: 'Alpha Plus',
    priceFils: 3000,
    billingPeriod: 'monthly',
    benefits: [],
    ...over,
  };
}

export function percentOff(bps: number, over: Partial<Modifier> = {}): Modifier {
  return {
    kind: 'percent_off',
    target: 'item_subtotal',
    bps,
    maxDiscountFils: null,
    source: { kind: 'offer', offerId: 'o-percent' },
    minSpendFils: null,
    firstOrderOnly: false,
    label: null,
    ...over,
  } as Modifier;
}

export function freeDelivery(over: Partial<Modifier> = {}): Modifier {
  return {
    kind: 'free_delivery',
    target: 'delivery_fee',
    source: { kind: 'offer', offerId: 'o-free-delivery' },
    minSpendFils: null,
    firstOrderOnly: false,
    label: null,
    ...over,
  } as Modifier;
}
