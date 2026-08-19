import { describe, expect, it } from 'vitest';

import { mapCandidates } from './candidate-mapping';
import type {
  CurrentListingRow,
  CurrentOfferRow,
  CurrentPriceRow,
  ListingRow,
  MapCandidatesInput,
  SubscriptionRow,
} from './candidate-mapping';

/**
 * Row builders. Every field the `current_*` views expose is nullable, and
 * narrowing those nulls is most of what the mapper does — so the defaults here
 * are deliberately "fully populated", and each test nulls out only the field it
 * is about.
 */

const CAPTURED_AT = '2026-01-01T00:00:00.000Z';

function listing(over: Partial<ListingRow> = {}): ListingRow {
  return {
    id: 'l-1',
    platformId: 'p-1',
    platformSlug: 'alpha',
    platformName: 'Alpha',
    sortOrder: 1,
    ...over,
  };
}

function feeRow(over: Partial<CurrentListingRow> = {}): CurrentListingRow {
  return {
    listing_id: 'l-1',
    is_available: true,
    delivery_fee_fils: 500,
    service_fee_bps: 1000,
    min_order_fils: 1000,
    small_order_fee_fils: 300,
    small_order_threshold_fils: 2000,
    captured_at: CAPTURED_AT,
    ...over,
  };
}

function priceRow(over: Partial<CurrentPriceRow> = {}): CurrentPriceRow {
  return {
    listing_id: 'l-1',
    item_id: 'i-1',
    price_fils: 1000,
    is_available: true,
    captured_at: CAPTURED_AT,
    ...over,
  };
}

function offerRow(over: Partial<CurrentOfferRow> = {}): CurrentOfferRow {
  return {
    id: 'o-1',
    platform_id: 'p-1',
    listing_id: null,
    type: 'percent_off',
    title: null,
    value: 2000,
    max_discount_fils: null,
    min_spend_fils: null,
    first_order_only: false,
    payment_method_bound: null,
    code: null,
    terms_text: null,
    terms_url: null,
    ends_at: null,
    source: null,
    created_at: CAPTURED_AT,
    last_seen_at: CAPTURED_AT,
    ...over,
  };
}

function subscriptionRow(over: Partial<SubscriptionRow> = {}): SubscriptionRow {
  return {
    id: 's-1',
    platform_id: 'p-1',
    name: 'Alpha Plus',
    published_benefit_json: { version: 1, benefits: [{ kind: 'free_delivery' }] },
    source_url: 'https://example.test/terms',
    price_fils: 3000,
    billing_period: 'monthly',
    captured_at: CAPTURED_AT,
    is_active: true,
    ...over,
  };
}

function build(over: Partial<MapCandidatesInput> = {}) {
  return mapCandidates({
    listings: [listing()],
    currentListings: [feeRow()],
    currentPrices: [priceRow()],
    currentOffers: [],
    subscriptions: [],
    heldSubscriptionIds: [],
    ...over,
  });
}

describe('mapCandidates — fees', () => {
  it('maps a fully populated fee row', () => {
    const { candidates, excluded } = build();

    expect(excluded).toHaveLength(0);
    expect(candidates[0]?.fees).toEqual({
      deliveryFeeFils: 500,
      serviceFeeBps: 1000,
      minOrderFils: 1000,
      smallOrderFeeFils: 300,
      smallOrderThresholdFils: 2000,
    });
  });

  it('excludes a platform with no fee observation at all', () => {
    const { candidates, excluded } = build({ currentListings: [] });

    expect(candidates).toHaveLength(0);
    expect(excluded[0]).toEqual({
      platformId: 'p-1',
      platformSlug: 'alpha',
      reason: { kind: 'no_fee_observation' },
    });
  });

  it.each([['delivery_fee_fils'], ['service_fee_bps']])(
    'excludes a platform when the additive fee %s is missing',
    (column) => {
      const { candidates, excluded } = build({
        currentListings: [feeRow({ [column]: null })],
      });

      // Defaulting an additive fee to zero would quote the platform cheaper
      // than it is and send the user somewhere worse. Excluding is the only
      // honest option.
      expect(candidates).toHaveLength(0);
      expect(excluded[0]?.reason).toEqual({ kind: 'fee_component_missing', column });
    },
  );

  it('defaults a missing minimum order to permissive rather than excluding', () => {
    const { candidates, excluded } = build({
      currentListings: [feeRow({ min_order_fils: null })],
    });

    // A gate that only restricts cannot mislead about price, so absence means
    // "no minimum known" and the platform stays quotable.
    expect(excluded).toHaveLength(0);
    expect(candidates[0]?.fees.minOrderFils).toBe(0);
  });

  it('treats an absent small-order pair as no small-order fee', () => {
    const { candidates, warnings } = build({
      currentListings: [
        feeRow({ small_order_fee_fils: null, small_order_threshold_fils: null }),
      ],
    });

    expect(candidates[0]?.fees.smallOrderFeeFils).toBe(0);
    expect(candidates[0]?.fees.smallOrderThresholdFils).toBe(0);
    expect(warnings).toHaveLength(0);
  });

  it('warns and ignores a half-populated small-order pair', () => {
    const { candidates, warnings } = build({
      currentListings: [feeRow({ small_order_threshold_fils: null })],
    });

    expect(candidates[0]?.fees.smallOrderFeeFils).toBe(0);
    expect(warnings[0]).toContain('small-order fee and threshold');
  });

  it('carries listing availability through', () => {
    const { candidates } = build({ currentListings: [feeRow({ is_available: false })] });
    expect(candidates[0]?.listingAvailable).toBe(false);
  });
});

describe('mapCandidates — prices', () => {
  it('maps available prices by item id', () => {
    const { candidates } = build({
      currentPrices: [priceRow({ item_id: 'i-1', price_fils: 1200 })],
    });

    expect(candidates[0]?.prices.get('i-1')).toBe(1200);
  });

  it('maps an unavailable item to null, not to its last price', () => {
    const { candidates } = build({
      currentPrices: [priceRow({ item_id: 'i-1', price_fils: 900, is_available: false })],
    });

    // is_available false means the platform will not sell it today, whatever
    // price the row happens to carry.
    expect(candidates[0]?.prices.get('i-1')).toBeNull();
  });

  it('leaves an item absent when the platform has no row for it', () => {
    const { candidates } = build({ currentPrices: [] });
    expect(candidates[0]?.prices.has('i-1')).toBe(false);
  });

  it('only takes prices belonging to this listing', () => {
    const { candidates } = build({
      currentPrices: [priceRow({ listing_id: 'l-other', item_id: 'i-9', price_fils: 1 })],
    });

    expect(candidates[0]?.prices.has('i-9')).toBe(false);
  });

  it('collects every observation timestamp behind the candidate', () => {
    const { candidates } = build({
      currentPrices: [priceRow({ captured_at: '2026-02-02T00:00:00.000Z' })],
    });

    expect(candidates[0]?.capturedAts).toEqual([
      CAPTURED_AT,
      '2026-02-02T00:00:00.000Z',
    ]);
  });
});

describe('mapCandidates — offers', () => {
  it('maps percent_off with its cap', () => {
    const { candidates } = build({
      currentOffers: [offerRow({ value: 2000, max_discount_fils: 3000, min_spend_fils: 500 })],
    });

    expect(candidates[0]?.offerModifiers[0]).toEqual({
      kind: 'percent_off',
      target: 'item_subtotal',
      bps: 2000,
      maxDiscountFils: 3000,
      minSpendFils: 500,
      firstOrderOnly: false,
      label: null,
      source: { kind: 'offer', offerId: 'o-1' },
    });
  });

  it('maps flat_off in fils', () => {
    const { candidates } = build({
      currentOffers: [offerRow({ type: 'flat_off', value: 750 })],
    });

    expect(candidates[0]?.offerModifiers[0]).toMatchObject({
      kind: 'flat_off',
      target: 'item_subtotal',
      amountFils: 750,
    });
  });

  it('maps free_delivery', () => {
    const { candidates } = build({
      currentOffers: [offerRow({ type: 'free_delivery', value: null, first_order_only: true })],
    });

    expect(candidates[0]?.offerModifiers[0]).toMatchObject({
      kind: 'free_delivery',
      target: 'delivery_fee',
      firstOrderOnly: true,
    });
  });

  it('does NOT compute a payment-bound offer, but does surface it', () => {
    const { candidates } = build({
      currentOffers: [offerRow({ payment_method_bound: 'Visa', terms_text: '10% with Visa' })],
    });

    // Whether it applies depends on how the user pays, which the engine cannot
    // know. Computing it would overstate the saving for everyone paying by
    // another method.
    expect(candidates[0]?.offerModifiers).toHaveLength(0);
    expect(candidates[0]?.unmodelledOffers[0]).toEqual({
      offerId: 'o-1',
      type: 'percent_off',
      label: '10% with Visa',
    });
  });

  it.each([['bogo'], ['other']])('surfaces %s without guessing its arithmetic', (type) => {
    const { candidates } = build({ currentOffers: [offerRow({ type, value: null })] });

    expect(candidates[0]?.offerModifiers).toHaveLength(0);
    expect(candidates[0]?.unmodelledOffers[0]?.type).toBe(type);
  });

  it.each([['percent_off'], ['flat_off']])(
    'warns and skips a %s with no value',
    (type) => {
      const { candidates, warnings } = build({
        currentOffers: [offerRow({ type, value: null })],
      });

      expect(candidates[0]?.offerModifiers).toHaveLength(0);
      expect(candidates[0]?.unmodelledOffers).toHaveLength(1);
      expect(warnings[0]).toContain('no value');
    },
  );

  it('applies a platform-wide offer to every listing on that platform', () => {
    const { candidates } = build({
      listings: [listing({ id: 'l-1' })],
      currentOffers: [offerRow({ listing_id: null })],
    });

    expect(candidates[0]?.offerModifiers).toHaveLength(1);
  });

  it('ignores an offer scoped to a different listing', () => {
    const { candidates } = build({
      currentOffers: [offerRow({ listing_id: 'l-other' })],
    });

    expect(candidates[0]?.offerModifiers).toHaveLength(0);
  });

  it('ignores an offer belonging to a different platform', () => {
    const { candidates } = build({
      currentOffers: [offerRow({ platform_id: 'p-other' })],
    });

    expect(candidates[0]?.offerModifiers).toHaveLength(0);
  });
});

describe('mapCandidates — subscriptions', () => {
  it('splits held from available', () => {
    const { candidates } = build({
      subscriptions: [subscriptionRow({ id: 's-held' }), subscriptionRow({ id: 's-open' })],
      heldSubscriptionIds: ['s-held'],
    });

    expect(candidates[0]?.heldSubscriptions.map((s) => s.subscriptionId)).toEqual(['s-held']);
    expect(candidates[0]?.availableSubscriptions.map((s) => s.subscriptionId)).toEqual([
      's-open',
    ]);
  });

  it('treats every programme as available for an anonymous user', () => {
    const { candidates } = build({
      subscriptions: [subscriptionRow()],
      heldSubscriptionIds: [],
    });

    expect(candidates[0]?.heldSubscriptions).toHaveLength(0);
    expect(candidates[0]?.availableSubscriptions).toHaveLength(1);
  });

  it('carries price and billing period through for the upsell claim', () => {
    const { candidates } = build({ subscriptions: [subscriptionRow()] });

    expect(candidates[0]?.availableSubscriptions[0]).toMatchObject({
      name: 'Alpha Plus',
      priceFils: 3000,
      billingPeriod: 'monthly',
    });
  });

  it('nulls a billing period the check constraint would not allow', () => {
    const { candidates } = build({
      subscriptions: [subscriptionRow({ billing_period: 'fortnightly' })],
    });

    // The constraint is invisible to TypeScript, so anything unexpected is
    // discarded rather than trusted through.
    expect(candidates[0]?.availableSubscriptions[0]?.billingPeriod).toBeNull();
  });

  it('makes a subscription inert when its benefits will not parse, without throwing', () => {
    const { candidates, warnings } = build({
      subscriptions: [subscriptionRow({ published_benefit_json: { nonsense: true } })],
    });

    // One bad curated row degrades that platform's accuracy. It must not take
    // down a comparison the user is waiting on.
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.availableSubscriptions).toHaveLength(0);
    expect(warnings[0]).toContain('unreadable benefits');
  });

  it('skips an inactive programme', () => {
    const { candidates } = build({
      subscriptions: [subscriptionRow({ is_active: false })],
    });

    expect(candidates[0]?.availableSubscriptions).toHaveLength(0);
  });

  it('ignores a programme belonging to another platform', () => {
    const { candidates } = build({
      subscriptions: [subscriptionRow({ platform_id: 'p-other' })],
    });

    expect(candidates[0]?.availableSubscriptions).toHaveLength(0);
  });
});

describe('mapCandidates — multiple platforms', () => {
  it('quotes the platforms it can and excludes the ones it cannot, in one pass', () => {
    const { candidates, excluded } = build({
      listings: [
        listing({ id: 'l-1', platformId: 'p-1', platformSlug: 'alpha', sortOrder: 1 }),
        listing({ id: 'l-2', platformId: 'p-2', platformSlug: 'beta', sortOrder: 2 }),
      ],
      currentListings: [feeRow({ listing_id: 'l-1' })],
      currentPrices: [priceRow({ listing_id: 'l-1' })],
    });

    // A platform missing data does not suppress the ones that have it.
    expect(candidates.map((c) => c.platformSlug)).toEqual(['alpha']);
    expect(excluded.map((e) => e.platformSlug)).toEqual(['beta']);
  });
});
