import { describe, expect, it } from 'vitest';

import { compare } from './engine';
import {
  CAPTURED_AT,
  ITEMS,
  SEEDED,
  candidate,
  fees,
  freeDelivery,
  percentOff,
  subscription,
} from './fixtures';
import type { BasketLine, CompareInput } from './types';

const BASKET_A: BasketLine[] = [
  { itemId: ITEMS.chicken, qty: 2 },
  { itemId: ITEMS.hummus, qty: 1 },
];

const BASKET_B: BasketLine[] = [
  { itemId: ITEMS.beef, qty: 2 },
  { itemId: ITEMS.chicken, qty: 2 },
  { itemId: ITEMS.juice, qty: 1 },
];

const BASKET_C: BasketLine[] = [{ itemId: ITEMS.falafel, qty: 1 }];

function input(over: Partial<CompareInput> = {}): CompareInput {
  return {
    basket: BASKET_A,
    candidates: [SEEDED.talabat(), SEEDED.keeta(), SEEDED.deliveroo()],
    defaultPlatformId: 'p-talabat',
    isFirstOrder: false,
    ...over,
  };
}

describe('compare — seeded Al Mallah data, no offers, no subscriptions', () => {
  it('Basket A: Keeta wins on fees despite not being cheapest on every item', () => {
    const result = compare(input({ basket: BASKET_A }));

    // Keeta has the cheaper chicken (1400 vs 1500) AND the cheaper hummus, but
    // the point of the test is the fee structure: zero service fee plus the
    // lowest delivery fee is what carries it.
    expect(result.recommended?.platformSlug).toBe('keeta');
    expect(result.ranked.map((q) => [q.platformSlug, q.totalFils])).toEqual([
      ['keeta', 4800],
      ['talabat', 5670],
      ['deliveroo', 6276],
    ]);
  });

  it('Basket A: savings are measured against the default platform, not the runner-up', () => {
    const result = compare(input({ basket: BASKET_A, defaultPlatformId: 'p-talabat' }));

    expect(result.defaultPlatformQuote?.platformSlug).toBe('talabat');
    expect(result.savingsVsDefaultFils).toBe(5670 - 4800);
  });

  it('Basket B: Deliveroo drops out entirely for not carrying the juice', () => {
    const result = compare(input({ basket: BASKET_B }));

    expect(result.ineligible).toContainEqual({
      platformId: 'p-deliveroo',
      platformSlug: 'deliveroo',
      because: { kind: 'item_not_carried', itemId: ITEMS.juice },
    });
    expect(result.ranked.map((q) => q.platformSlug)).not.toContain('deliveroo');
  });

  it('Basket C: no platform can fulfil an order below every minimum', () => {
    const result = compare(input({ basket: BASKET_C }));

    // The falafel wrap costs 1150-1250 fils; the lowest minimum order is 1500.
    // `recommended` being null is the whole point — it is what forces the UI to
    // render this state rather than reading into an empty array.
    expect(result.recommended).toBeNull();
    expect(result.ranked).toHaveLength(0);
    expect(result.savingsVsDefaultFils).toBeNull();
    expect(result.ineligible.map((i) => i.because.kind)).toEqual([
      'below_minimum',
      'below_minimum',
      'below_minimum',
    ]);
  });

  it('reports the oldest observation behind the quotes it used', () => {
    const result = compare(input({ basket: BASKET_A }));
    expect(result.oldestCapturedAt).toBe(CAPTURED_AT);
  });
});

describe('compare — offers', () => {
  it("Basket B: Talabat's 20%-over-50-AED offer flips the winner", () => {
    const talabat = SEEDED.talabat();
    const result = compare(
      input({
        basket: BASKET_B,
        candidates: [
          candidate({
            ...talabat,
            offerModifiers: [
              percentOff(2000, { minSpendFils: 5000, maxDiscountFils: 2000 }),
            ],
          }),
          SEEDED.keeta(),
          SEEDED.deliveroo(),
        ],
      }),
    );

    // Without the offer Keeta wins Basket B at 9100. The discount unlocks at a
    // 5000-fil subtotal and Talabat's is 8800, so 20% comes off and Talabat
    // takes it. This is the case that justifies having an engine at all.
    expect(result.recommended?.platformSlug).toBe('talabat');
    expect(result.recommended?.totalFils).toBe(8442);
    expect(result.recommended?.discountFils).toBe(1760);
  });

  it('the seeded cap does not bind on Basket B, but is genuinely enforced', () => {
    const withCap = compare(
      input({
        basket: BASKET_B,
        candidates: [
          candidate({
            ...SEEDED.talabat(),
            offerModifiers: [
              percentOff(2000, { minSpendFils: 5000, maxDiscountFils: 2000 }),
            ],
          }),
        ],
        defaultPlatformId: null,
      }),
    );
    // 20% of 8800 is 1760, under the 2000 cap — asserted rather than assumed.
    expect(withCap.recommended?.discountFils).toBe(1760);

    const capped = compare(
      input({
        basket: BASKET_B,
        candidates: [
          candidate({
            ...SEEDED.talabat(),
            offerModifiers: [
              percentOff(2000, { minSpendFils: 5000, maxDiscountFils: 1000 }),
            ],
          }),
        ],
        defaultPlatformId: null,
      }),
    );
    expect(capped.recommended?.discountFils).toBe(1000);
  });

  it('an offer below its min spend does not apply', () => {
    // Basket A on Talabat is 4400, under the 5000 min spend.
    const result = compare(
      input({
        basket: BASKET_A,
        candidates: [
          candidate({
            ...SEEDED.talabat(),
            offerModifiers: [percentOff(2000, { minSpendFils: 5000 })],
          }),
        ],
        defaultPlatformId: null,
      }),
    );

    expect(result.recommended?.discountFils).toBe(0);
    expect(result.recommended?.totalFils).toBe(5670);
  });

  it('a first-order-only offer does not apply to a repeat order', () => {
    const candidates = [
      candidate({
        ...SEEDED.deliveroo(),
        offerModifiers: [freeDelivery({ firstOrderOnly: true, minSpendFils: 4000 })],
      }),
    ];

    const repeat = compare(
      input({ basket: BASKET_A, candidates, defaultPlatformId: null, isFirstOrder: false }),
    );
    expect(repeat.recommended?.deliveryFeeFils).toBe(1300);

    const first = compare(
      input({ basket: BASKET_A, candidates, defaultPlatformId: null, isFirstOrder: true }),
    );
    expect(first.recommended?.deliveryFeeFils).toBe(0);
  });
});

describe('compare — subscriptions and stacking', () => {
  it('benefits on different components stack', () => {
    const result = compare(
      input({
        basket: BASKET_B,
        candidates: [
          candidate({
            ...SEEDED.talabat(),
            offerModifiers: [percentOff(2000, { minSpendFils: 5000 })],
            heldSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
        defaultPlatformId: null,
      }),
    );

    // Promo hits the subtotal, subscription hits delivery — both apply.
    expect(result.recommended?.discountFils).toBe(1760);
    expect(result.recommended?.deliveryFeeFils).toBe(0);
    expect(result.recommended?.appliedModifiers.map((m) => m.component).sort()).toEqual([
      'delivery_fee',
      'item_subtotal',
    ]);
  });

  it('benefits on the same component compete — only the larger applies', () => {
    const result = compare(
      input({
        basket: BASKET_B,
        candidates: [
          candidate({
            ...SEEDED.talabat(),
            offerModifiers: [percentOff(2000)],
            heldSubscriptions: [
              subscription({
                benefits: [
                  percentOff(5000, {
                    maxDiscountFils: 3000,
                    source: { kind: 'subscription', subscriptionId: 'sub-talabat-pro' },
                  }),
                ],
              }),
            ],
          }),
        ],
        defaultPlatformId: null,
      }),
    );

    // 50% of 8800 is 4400, capped at 3000. The 20% promo is worth 1760. Only
    // the 3000 applies — they do not sum to 4760.
    expect(result.recommended?.discountFils).toBe(3000);
    const subtotalWin = result.recommended?.appliedModifiers.find(
      (m) => m.component === 'item_subtotal',
    );
    expect(subtotalWin?.source).toEqual({
      kind: 'subscription',
      subscriptionId: 'sub-talabat-pro',
    });
  });

  it('a subscription the user does not hold does not affect the quote', () => {
    const held = compare(
      input({
        basket: BASKET_A,
        candidates: [
          candidate({
            ...SEEDED.talabat(),
            heldSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
        defaultPlatformId: null,
      }),
    );
    const notHeld = compare(
      input({
        basket: BASKET_A,
        candidates: [
          candidate({
            ...SEEDED.talabat(),
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
        defaultPlatformId: null,
      }),
    );

    expect(held.recommended?.deliveryFeeFils).toBe(0);
    expect(notHeld.recommended?.deliveryFeeFils).toBe(1050);
  });
});

describe('compare — upsell', () => {
  it('reports what an unheld subscription would save on this order', () => {
    const result = compare(
      input({
        basket: BASKET_A,
        candidates: [
          candidate({
            ...SEEDED.talabat(),
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
        defaultPlatformId: null,
      }),
    );

    expect(result.upsells).toHaveLength(1);
    expect(result.upsells[0]).toMatchObject({
      subscriptionName: 'Talabat Pro',
      savingOnThisOrderFils: 1050,
      subscriptionPriceFils: 2900,
      billingPeriod: 'monthly',
    });
  });

  it('flags when a subscription would change the recommendation', () => {
    // Talabat loses Basket A to Keeta by 870. Free delivery is worth 1050, so
    // holding the programme would make Talabat the cheapest option — the
    // strongest form of the pitch, for the user and for a partner.
    const result = compare(
      input({
        basket: BASKET_A,
        candidates: [
          candidate({
            ...SEEDED.talabat(),
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
          SEEDED.keeta(),
        ],
        defaultPlatformId: null,
      }),
    );

    expect(result.recommended?.platformSlug).toBe('keeta');
    expect(result.upsells[0]?.wouldBecomeRecommended).toBe(true);
    expect(result.upsells[0]?.hypotheticalTotalFils).toBe(4620);
  });

  it('reports a zero saving truthfully when a promo already beats the benefit', () => {
    const result = compare(
      input({
        basket: BASKET_A,
        candidates: [
          candidate({
            ...SEEDED.talabat(),
            offerModifiers: [freeDelivery()],
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
        defaultPlatformId: null,
      }),
    );

    // Delivery is already free from the promo, so the subscription adds
    // nothing. Never invent a saving to make the upsell look better.
    expect(result.upsells[0]?.savingOnThisOrderFils).toBe(0);
    expect(result.upsells[0]?.wouldBecomeRecommended).toBe(false);
  });

  it('does not offer an upsell for a platform that cannot fulfil the basket', () => {
    const result = compare(
      input({
        basket: BASKET_B,
        candidates: [
          candidate({
            ...SEEDED.deliveroo(),
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
        defaultPlatformId: null,
      }),
    );

    // Deliveroo does not carry the juice. No subscription fixes that.
    expect(result.upsells).toHaveLength(0);
  });
});

describe('compare — invariants', () => {
  it('ranks deterministically when totals tie', () => {
    const twin = (id: string, sortOrder: number) =>
      candidate({
        platformId: id,
        platformSlug: id,
        sortOrder,
        fees: fees({ deliveryFeeFils: 1000, serviceFeeBps: 0, minOrderFils: 0 }),
        prices: new Map([[ITEMS.chicken, 1500]]),
      });

    const forward = compare(
      input({
        basket: [{ itemId: ITEMS.chicken, qty: 2 }],
        candidates: [twin('b', 2), twin('a', 1)],
        defaultPlatformId: null,
      }),
    );
    const reversed = compare(
      input({
        basket: [{ itemId: ITEMS.chicken, qty: 2 }],
        candidates: [twin('a', 1), twin('b', 2)],
        defaultPlatformId: null,
      }),
    );

    expect(forward.ranked.map((q) => q.platformId)).toEqual(['a', 'b']);
    expect(reversed.ranked.map((q) => q.platformId)).toEqual(['a', 'b']);
  });

  it('every fils figure in every quote is an integer', () => {
    const result = compare(
      input({
        basket: BASKET_B,
        candidates: [
          candidate({
            ...SEEDED.talabat(),
            // 3333 bps against an odd subtotal is the kind of input that
            // produces a float if any rounding site was missed.
            offerModifiers: [percentOff(3333)],
          }),
          SEEDED.keeta(),
        ],
        defaultPlatformId: 'p-keeta',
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

  it('an unavailable listing is ineligible regardless of price', () => {
    const result = compare(
      input({
        basket: BASKET_A,
        candidates: [candidate({ ...SEEDED.keeta(), listingAvailable: false })],
        defaultPlatformId: null,
      }),
    );

    expect(result.recommended).toBeNull();
    expect(result.ineligible[0]?.because.kind).toBe('listing_unavailable');
  });

  it('does not mutate its inputs', () => {
    const candidates = [SEEDED.talabat(), SEEDED.keeta()];
    const snapshot = JSON.stringify(candidates.map((c) => [...c.prices.entries()]));

    compare(input({ basket: BASKET_A, candidates }));

    expect(JSON.stringify(candidates.map((c) => [...c.prices.entries()]))).toBe(snapshot);
  });
});
