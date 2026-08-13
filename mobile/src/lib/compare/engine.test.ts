import { describe, expect, it } from 'vitest';

import { compare } from './engine';
import {
  CAPTURED_AT,
  ITEMS,
  candidate,
  fees,
  freeDelivery,
  percentOff,
  platform,
  subscription,
} from './fixtures';
import type { BasketLine, CompareInput } from './types';

const ONE_A: BasketLine[] = [{ itemId: ITEMS.a, qty: 1 }];
const TWO_A: BasketLine[] = [{ itemId: ITEMS.a, qty: 2 }];

function input(over: Partial<CompareInput>): CompareInput {
  return {
    basket: ONE_A,
    candidates: [],
    defaultPlatformId: null,
    isFirstOrder: false,
    ...over,
  };
}

describe('compare — ranking', () => {
  it('the cheapest ITEM price does not win if the fees are worse', () => {
    // This is the product's central claim, so it gets an explicit test rather
    // than being demonstrated incidentally.
    //   alpha: 1000 + 10% svc (100) + 500 delivery = 1600
    //   beta:   900 + 10% svc  (90) + 900 delivery = 1890
    // beta is 100 cheaper on the item and 290 more expensive overall.
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }),
          platform('beta', { a: 900 }, { fees: fees({ deliveryFeeFils: 900 }) }),
        ],
      }),
    );

    expect(result.recommended?.platformSlug).toBe('alpha');
    expect(result.ranked.map((q) => [q.platformSlug, q.totalFils])).toEqual([
      ['alpha', 1600],
      ['beta', 1890],
    ]);
  });

  it('multiplies unit price by quantity', () => {
    const result = compare(
      input({ basket: TWO_A, candidates: [platform('alpha', { a: 1000 })] }),
    );

    // 2000 + 200 svc + 500 delivery
    expect(result.recommended?.itemSubtotalFils).toBe(2000);
    expect(result.recommended?.totalFils).toBe(2700);
  });

  it('measures savings against the default platform, not the runner-up', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }),
          platform('beta', { a: 1200 }),
          platform('gamma', { a: 2000 }),
        ],
        defaultPlatformId: 'p-gamma',
      }),
    );

    // Cheapest is alpha at 1600; the user's usual app is gamma at 2700.
    // The saving is the counterfactual, not the margin over second place.
    expect(result.recommended?.platformSlug).toBe('alpha');
    expect(result.defaultPlatformQuote?.platformSlug).toBe('gamma');
    expect(result.savingsVsDefaultFils).toBe(2700 - 1600);
  });

  it('reports no saving when the default platform cannot be quoted', () => {
    const result = compare(
      input({
        candidates: [platform('alpha', { a: 1000 })],
        defaultPlatformId: 'p-missing',
      }),
    );

    // Null, not zero: an unknown baseline must not be reported as "no saving".
    expect(result.savingsVsDefaultFils).toBeNull();
    expect(result.defaultPlatformQuote).toBeNull();
  });

  it('reports the oldest observation behind the quotes it used', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }, { capturedAts: ['2026-03-01T00:00:00.000Z'] }),
          platform('beta', { a: 5000 }, { capturedAts: [CAPTURED_AT] }),
        ],
      }),
    );

    expect(result.oldestCapturedAt).toBe(CAPTURED_AT);
  });
});

describe('compare — eligibility', () => {
  it('excludes a platform that does not carry an item in the basket', () => {
    const result = compare(
      input({
        basket: [
          { itemId: ITEMS.a, qty: 1 },
          { itemId: ITEMS.b, qty: 1 },
        ],
        candidates: [
          platform('alpha', { a: 1000, b: 1000 }),
          platform('beta', { a: 100, b: null }),
        ],
      }),
    );

    // beta would be far cheaper on item A, but it cannot sell the whole basket.
    // Quoting a partial basket would compare two different orders.
    expect(result.recommended?.platformSlug).toBe('alpha');
    expect(result.ineligible).toContainEqual({
      platformId: 'p-beta',
      platformSlug: 'beta',
      because: { kind: 'item_not_carried', itemId: ITEMS.b },
    });
  });

  it('treats an item missing from the price list as not carried', () => {
    const result = compare(
      input({ basket: [{ itemId: ITEMS.c, qty: 1 }], candidates: [platform('alpha', { a: 1000 })] }),
    );

    expect(result.ineligible[0]?.because).toEqual({
      kind: 'item_not_carried',
      itemId: ITEMS.c,
    });
  });

  it('excludes a platform whose listing is unavailable, whatever the price', () => {
    const result = compare(
      input({
        candidates: [platform('alpha', { a: 1 }, { listingAvailable: false })],
      }),
    );

    expect(result.recommended).toBeNull();
    expect(result.ineligible[0]?.because.kind).toBe('listing_unavailable');
  });

  it('excludes a basket below the minimum order rather than pricing it', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }, { fees: fees({ minOrderFils: 2000 }) }),
        ],
      }),
    );

    // Below the minimum the order cannot be placed at any price, so this is
    // ineligibility rather than expense.
    expect(result.ineligible[0]?.because).toEqual({
      kind: 'below_minimum',
      subtotalFils: 1000,
      minOrderFils: 2000,
    });
  });

  it('recommends null when NO platform can fulfil the basket', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }, { fees: fees({ minOrderFils: 5000 }) }),
          platform('beta', { a: 900 }, { fees: fees({ minOrderFils: 5000 }) }),
        ],
        defaultPlatformId: 'p-alpha',
      }),
    );

    // The whole point of typing `recommended` as nullable: this is a real state
    // the UI must render, not an error and not an empty-array edge case.
    expect(result.recommended).toBeNull();
    expect(result.ranked).toHaveLength(0);
    expect(result.savingsVsDefaultFils).toBeNull();
    expect(result.ineligible).toHaveLength(2);
  });

  it('charges a small-order fee below the threshold but does not block the order', () => {
    const smallOrder = fees({ smallOrderFeeFils: 300, smallOrderThresholdFils: 2000 });

    const below = compare(input({ candidates: [platform('alpha', { a: 1000 }, { fees: smallOrder })] }));
    expect(below.recommended?.smallOrderFeeFils).toBe(300);

    const above = compare(
      input({ basket: TWO_A, candidates: [platform('alpha', { a: 1500 }, { fees: smallOrder })] }),
    );
    expect(above.recommended?.smallOrderFeeFils).toBe(0);
  });
});

describe('compare — offers', () => {
  it('applies a percentage discount to the item subtotal', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }, { offerModifiers: [percentOff(2000)] }),
        ],
      }),
    );

    // 1000 - 200 = 800 subtotal, 10% svc on the DISCOUNTED subtotal = 80,
    // plus 500 delivery.
    expect(result.recommended?.discountFils).toBe(200);
    expect(result.recommended?.serviceFeeFils).toBe(80);
    expect(result.recommended?.totalFils).toBe(1380);
  });

  it('an offer can flip which platform is recommended', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }, { offerModifiers: [percentOff(5000)] }),
          platform('beta', { a: 800 }),
        ],
      }),
    );

    // Without the offer beta wins (800 + 80 + 500 = 1380) against alpha's 1600.
    // Half off alpha's item takes it to 500 + 50 + 500 = 1050.
    expect(result.recommended?.platformSlug).toBe('alpha');
    expect(result.recommended?.totalFils).toBe(1050);
  });

  it('caps a discount when the cap binds', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 10_000 }, {
            offerModifiers: [percentOff(5000, { maxDiscountFils: 3000 })],
          }),
        ],
      }),
    );

    // 50% of 10000 is 5000, but the terms cap it at 3000. Before
    // offers.max_discount_fils existed this returned 5000 and overstated the
    // saving — the failure mode that costs trust at checkout.
    expect(result.recommended?.discountFils).toBe(3000);
  });

  it('ignores a cap that does not bind', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }, {
            offerModifiers: [percentOff(2000, { maxDiscountFils: 5000 })],
          }),
        ],
      }),
    );

    expect(result.recommended?.discountFils).toBe(200);
  });

  it('does not apply an offer below its minimum spend', () => {
    const offer = percentOff(2000, { minSpendFils: 5000 });

    const below = compare(
      input({ candidates: [platform('alpha', { a: 1000 }, { offerModifiers: [offer] })] }),
    );
    expect(below.recommended?.discountFils).toBe(0);

    const above = compare(
      input({ candidates: [platform('alpha', { a: 5000 }, { offerModifiers: [offer] })] }),
    );
    expect(above.recommended?.discountFils).toBe(1000);
  });

  it('does not apply a first-order-only offer to a repeat order', () => {
    const candidates = [
      platform('alpha', { a: 1000 }, { offerModifiers: [freeDelivery({ firstOrderOnly: true })] }),
    ];

    const repeat = compare(input({ candidates, isFirstOrder: false }));
    expect(repeat.recommended?.deliveryFeeFils).toBe(500);

    const first = compare(input({ candidates, isFirstOrder: true }));
    expect(first.recommended?.deliveryFeeFils).toBe(0);
  });
});

describe('compare — subscriptions and stacking', () => {
  it('stacks benefits that target different bill components', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }, {
            offerModifiers: [percentOff(2000)],
            heldSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
      }),
    );

    // Promo hits the subtotal, subscription hits delivery — both apply, because
    // they are not competing for the same part of the bill.
    expect(result.recommended?.discountFils).toBe(200);
    expect(result.recommended?.deliveryFeeFils).toBe(0);
    expect(result.recommended?.totalFils).toBe(880);
    expect(result.recommended?.appliedModifiers.map((m) => m.component).sort()).toEqual([
      'delivery_fee',
      'item_subtotal',
    ]);
  });

  it('does NOT stack benefits competing for the same component — the larger wins', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }, {
            offerModifiers: [percentOff(2000)],
            heldSubscriptions: [
              subscription({
                benefits: [
                  percentOff(5000, {
                    source: { kind: 'subscription', subscriptionId: 'sub-plus' },
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    );

    // 50% is 500 and 20% is 200. The discount is 500, not 700.
    expect(result.recommended?.discountFils).toBe(500);
    expect(
      result.recommended?.appliedModifiers.find((m) => m.component === 'item_subtotal')?.source,
    ).toEqual({ kind: 'subscription', subscriptionId: 'sub-plus' });
  });

  it('waives the service fee when a benefit targets it', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }, {
            heldSubscriptions: [
              subscription({
                benefits: [
                  {
                    kind: 'service_fee_waived',
                    target: 'service_fee',
                    source: { kind: 'subscription', subscriptionId: 'sub-plus' },
                    minSpendFils: null,
                    firstOrderOnly: false,
                    label: null,
                  },
                ],
              }),
            ],
          }),
        ],
      }),
    );

    expect(result.recommended?.serviceFeeFils).toBe(0);
    expect(result.recommended?.totalFils).toBe(1500);
  });

  it('ignores the benefits of a subscription the user does not hold', () => {
    const perk = subscription({ benefits: [freeDelivery()] });

    const held = compare(
      input({ candidates: [platform('alpha', { a: 1000 }, { heldSubscriptions: [perk] })] }),
    );
    const notHeld = compare(
      input({ candidates: [platform('alpha', { a: 1000 }, { availableSubscriptions: [perk] })] }),
    );

    expect(held.recommended?.deliveryFeeFils).toBe(0);
    expect(notHeld.recommended?.deliveryFeeFils).toBe(500);
  });
});

describe('compare — upsell', () => {
  it('reports what an unheld subscription would save on this order', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }, {
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
      }),
    );

    expect(result.upsells).toHaveLength(1);
    expect(result.upsells[0]).toMatchObject({
      subscriptionName: 'Alpha Plus',
      currentTotalFils: 1600,
      hypotheticalTotalFils: 1100,
      savingOnThisOrderFils: 500,
      subscriptionPriceFils: 3000,
      billingPeriod: 'monthly',
    });
  });

  it('flags when holding a subscription would change the recommendation', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }, {
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
          platform('beta', { a: 900 }),
        ],
      }),
    );

    // beta wins at 1490 against alpha's 1600. Free delivery would put alpha at
    // 1100 — the strongest form of the pitch, for the user and for a partner.
    expect(result.recommended?.platformSlug).toBe('beta');
    expect(result.upsells[0]?.wouldBecomeRecommended).toBe(true);
    expect(result.upsells[0]?.hypotheticalTotalFils).toBe(1100);
  });

  it('does not claim a subscription would win when it still loses', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }, {
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
          platform('beta', { a: 100 }),
        ],
      }),
    );

    // beta is 610 all-in; alpha with free delivery is still 1100.
    expect(result.upsells[0]?.savingOnThisOrderFils).toBe(500);
    expect(result.upsells[0]?.wouldBecomeRecommended).toBe(false);
  });

  it('reports a zero saving truthfully when an offer already beats the benefit', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { a: 1000 }, {
            offerModifiers: [freeDelivery()],
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
      }),
    );

    // Delivery is already free, so the subscription adds nothing to THIS order.
    // Never invent a saving to make an upsell look better.
    expect(result.upsells[0]?.savingOnThisOrderFils).toBe(0);
    expect(result.upsells[0]?.wouldBecomeRecommended).toBe(false);
  });

  it('does not offer an upsell for a platform that cannot fulfil the basket', () => {
    const result = compare(
      input({
        basket: [{ itemId: ITEMS.b, qty: 1 }],
        candidates: [
          platform('alpha', { a: 1000, b: null }, {
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
      }),
    );

    // No subscription makes a platform start carrying an item.
    expect(result.upsells).toHaveLength(0);
  });
});

describe('compare — invariants', () => {
  it('ranks deterministically when totals tie', () => {
    const twin = (slug: string, sortOrder: number) =>
      platform(slug, { a: 1000 }, { sortOrder });

    const forward = compare(input({ candidates: [twin('b', 2), twin('a', 1)] }));
    const reversed = compare(input({ candidates: [twin('a', 1), twin('b', 2)] }));

    expect(forward.ranked.map((q) => q.platformSlug)).toEqual(['a', 'b']);
    expect(reversed.ranked.map((q) => q.platformSlug)).toEqual(['a', 'b']);
  });

  it('keeps every fils figure an integer', () => {
    const result = compare(
      input({
        basket: [{ itemId: ITEMS.a, qty: 3 }],
        candidates: [
          // 3333 bps against an odd subtotal and a 777 bps service fee is the
          // kind of input that yields a float if a rounding site was missed.
          platform('alpha', { a: 999 }, {
            fees: fees({ serviceFeeBps: 777 }),
            offerModifiers: [percentOff(3333)],
          }),
          platform('beta', { a: 1001 }, { fees: fees({ serviceFeeBps: 333 }) }),
        ],
        defaultPlatformId: 'p-beta',
      }),
    );

    for (const quote of result.ranked) {
      expect(Number.isInteger(quote.itemSubtotalFils)).toBe(true);
      expect(Number.isInteger(quote.discountFils)).toBe(true);
      expect(Number.isInteger(quote.serviceFeeFils)).toBe(true);
      expect(Number.isInteger(quote.deliveryFeeFils)).toBe(true);
      expect(Number.isInteger(quote.smallOrderFeeFils)).toBe(true);
      expect(Number.isInteger(quote.totalFils)).toBe(true);
    }
    expect(Number.isInteger(result.savingsVsDefaultFils)).toBe(true);
  });

  it('never lets a discount take a component below zero', () => {
    const result = compare(
      input({
        candidates: [
          candidate({
            prices: new Map([[ITEMS.a, 1000]]),
            offerModifiers: [
              {
                kind: 'flat_off',
                target: 'item_subtotal',
                amountFils: 99_999,
                source: { kind: 'offer', offerId: 'o-huge' },
                minSpendFils: null,
                firstOrderOnly: false,
                label: null,
              },
            ],
          }),
        ],
      }),
    );

    expect(result.recommended?.discountFils).toBe(1000);
    expect(result.recommended?.serviceFeeFils).toBe(0);
    expect(result.recommended?.totalFils).toBe(500);
  });

  it('does not mutate its inputs', () => {
    const candidates = [platform('alpha', { a: 1000 }), platform('beta', { a: 900 })];
    const snapshot = JSON.stringify(candidates.map((c) => [...c.prices.entries()]));

    compare(input({ candidates }));

    expect(JSON.stringify(candidates.map((c) => [...c.prices.entries()]))).toBe(snapshot);
  });
});
