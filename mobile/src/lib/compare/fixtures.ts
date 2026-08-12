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
 * Every builder takes `Partial<T>` overrides on top of a sensible default, so a
 * test shows only the fields it actually varies. Written as literals instead,
 * each test would carry a dozen irrelevant numbers and a reader could not tell
 * which one the test is about.
 *
 * The platform figures below are the real seeded Al Mallah data, so the basket
 * tests double as regression tests against curated rows.
 */

export const CAPTURED_AT = '2026-08-12T09:19:33.337626Z';

export const ITEMS = {
  chicken: 'item-chicken-shawarma-wrap',
  beef: 'item-beef-shawarma-wrap',
  falafel: 'item-falafel-wrap',
  hummus: 'item-hummus-regular',
  juice: 'item-fresh-juice-cocktail',
} as const;

export function fees(over: Partial<PlatformFees> = {}): PlatformFees {
  return {
    deliveryFeeFils: 1050,
    serviceFeeBps: 500,
    minOrderFils: 2000,
    smallOrderFeeFils: 500,
    smallOrderThresholdFils: 3000,
    ...over,
  };
}

export function candidate(over: Partial<PlatformCandidate> = {}): PlatformCandidate {
  return {
    platformId: 'p-talabat',
    platformSlug: 'talabat',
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

export function subscription(over: Partial<SubscriptionOffer> = {}): SubscriptionOffer {
  return {
    subscriptionId: 'sub-talabat-pro',
    name: 'Talabat Pro',
    priceFils: 2900,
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

/** The three seeded platforms, priced exactly as the database holds them. */
export const SEEDED = {
  talabat: () =>
    candidate({
      platformId: 'p-talabat',
      platformSlug: 'talabat',
      sortOrder: 1,
      fees: fees({
        deliveryFeeFils: 1050,
        serviceFeeBps: 500,
        minOrderFils: 2000,
        smallOrderFeeFils: 500,
        smallOrderThresholdFils: 3000,
      }),
      prices: priceMap({ chicken: 1500, beef: 1800, falafel: 1200, hummus: 1400, juice: 2200 }),
    }),

  keeta: () =>
    candidate({
      platformId: 'p-keeta',
      platformSlug: 'keeta',
      sortOrder: 2,
      fees: fees({
        deliveryFeeFils: 700,
        serviceFeeBps: 0,
        minOrderFils: 1500,
        smallOrderFeeFils: 600,
        smallOrderThresholdFils: 2500,
      }),
      prices: priceMap({ chicken: 1400, beef: 1750, falafel: 1250, hummus: 1300, juice: 2100 }),
    }),

  deliveroo: () =>
    candidate({
      platformId: 'p-deliveroo',
      platformSlug: 'deliveroo',
      sortOrder: 3,
      fees: fees({
        deliveryFeeFils: 1300,
        serviceFeeBps: 700,
        minOrderFils: 2500,
        smallOrderFeeFils: 400,
        smallOrderThresholdFils: 3500,
      }),
      // Cocktail Juice is genuinely not carried here — the null is seeded.
      prices: priceMap({ chicken: 1600, beef: 1900, falafel: 1150, hummus: 1450, juice: null }),
    }),
};

function priceMap(prices: Record<keyof typeof ITEMS, Fils | null>): Map<string, Fils | null> {
  return new Map(
    Object.entries(prices).map(([key, value]) => [ITEMS[key as keyof typeof ITEMS], value]),
  );
}
