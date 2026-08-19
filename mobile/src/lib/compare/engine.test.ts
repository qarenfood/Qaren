import { describe, expect, it } from 'vitest';

import { compare } from './engine';
import {
  CAPTURED_AT,
  candidate,
  fees,
  flatOff,
  freeDelivery,
  offer,
  percentOff,
  platform,
  subscription,
} from './fixtures';
import type { CompareInput } from './types';

/**
 * The engine's contract, offers-only.
 *
 * There is no basket and no order value here, which is what makes most of
 * these tests possible to read: a saving is either a number we can defend, a
 * bound, or an admission that we cannot say. Every figure below comes from the
 * fixture defaults — delivery 500 — not from the seeded catalogue.
 */
function input(over: Partial<CompareInput> = {}): CompareInput {
  return { candidates: [candidate()], defaultPlatformId: null, ...over };
}

describe('compare — ranking', () => {
  it('puts the biggest computable saving first', () => {
    // alpha saves the 500 delivery fee; beta saves a flat 300.
    const result = compare(
      input({
        candidates: [
          platform('alpha', { offerModifiers: [freeDelivery()] }),
          platform('beta', { offerModifiers: [flatOff(300)] }),
        ],
      }),
    );

    expect(result.ranked.map((p) => [p.platformSlug, p.bestSavingFils])).toEqual([
      ['alpha', 500],
      ['beta', 300],
    ]);
    expect(result.recommended?.platformSlug).toBe('alpha');
  });

  it('ranks a platform we cannot compute below one we can, whatever it might be worth', () => {
    // beta's 50% off could easily beat alpha's 300 — but with no order value we
    // cannot claim that, and ordering it by a number we do not have would be
    // inventing one. The offer still shows; it just cannot be ranked above.
    const result = compare(
      input({
        candidates: [
          platform('alpha', { offerModifiers: [flatOff(300)] }),
          platform('beta', { offerModifiers: [percentOff(5000)] }),
        ],
      }),
    );

    expect(result.ranked.map((p) => p.platformSlug)).toEqual(['alpha', 'beta']);
    expect(result.ranked[1].bestSavingFils).toBeNull();
    expect(result.ranked[1].offers).toHaveLength(1);
  });

  it('measures savings against the default platform, not the runner-up', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { offerModifiers: [freeDelivery()] }),
          platform('beta', { offerModifiers: [flatOff(300)] }),
          platform('gamma', { offerModifiers: [flatOff(100)] }),
        ],
        defaultPlatformId: 'p-gamma',
      }),
    );

    // Against gamma (100), not against the runner-up beta (300).
    expect(result.savingsVsDefaultFils).toBe(400);
    expect(result.defaultPlatformOffers?.platformSlug).toBe('gamma');
  });

  it('reports no saving when the default platform has nothing computable', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { offerModifiers: [freeDelivery()] }),
          platform('beta', { offerModifiers: [percentOff(2000)] }),
        ],
        defaultPlatformId: 'p-beta',
      }),
    );

    // An unknown baseline must not be reported as a zero difference.
    expect(result.savingsVsDefaultFils).toBeNull();
  });

  it('reports the oldest observation behind the platforms it used', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { capturedAts: ['2026-03-03T00:00:00.000Z'] }),
          platform('beta', { capturedAts: [CAPTURED_AT, '2026-02-02T00:00:00.000Z'] }),
        ],
      }),
    );

    expect(result.oldestCapturedAt).toBe(CAPTURED_AT);
  });
});

describe('compare — availability', () => {
  it('excludes a platform whose listing is unavailable', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { offerModifiers: [freeDelivery()] }),
          platform('beta', { listingAvailable: false, offerModifiers: [flatOff(9000)] }),
        ],
      }),
    );

    expect(result.ranked.map((p) => p.platformSlug)).toEqual(['alpha']);
    expect(result.ineligible).toEqual([
      { platformId: 'p-beta', platformSlug: 'beta', because: { kind: 'listing_unavailable' } },
    ]);
  });

  it('recommends null when no platform has a live offer', () => {
    const result = compare(
      input({ candidates: [platform('alpha'), platform('beta')] }),
    );

    // A real state, not an error: the platforms exist and are orderable, there
    // is simply nothing on offer to show.
    expect(result.recommended).toBeNull();
    expect(result.ranked).toHaveLength(2);
  });

  it('still recommends a platform whose only offer is uncomputable', () => {
    const result = compare(
      input({ candidates: [platform('alpha', { offerModifiers: [percentOff(2000)] })] }),
    );

    expect(result.recommended?.platformSlug).toBe('alpha');
    expect(result.recommended?.bestSavingFils).toBeNull();
  });
});

describe('compare — what a saving is worth', () => {
  it('values free delivery at exactly the delivery fee', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', {
            fees: fees({ deliveryFeeFils: 700 }),
            offerModifiers: [freeDelivery()],
          }),
        ],
      }),
    );

    expect(result.recommended?.bestSavingFils).toBe(700);
    expect(result.recommended?.offers[0].saving).toEqual({ kind: 'exact', fils: 700 });
  });

  it('values a flat discount at exactly its amount', () => {
    const result = compare(
      input({ candidates: [platform('alpha', { offerModifiers: [flatOff(1250)] })] }),
    );

    expect(result.recommended?.offers[0].saving).toEqual({ kind: 'exact', fils: 1250 });
  });

  it('reports a capped percentage as an upper bound, never as a figure', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', {
            offerModifiers: [percentOff(2000, { maxDiscountFils: 2000 })],
          }),
        ],
      }),
    );

    // "Save up to 20 AED" is honest and useful. Claiming 2000 outright would
    // not be — the cap is a ceiling, not the saving.
    expect(result.recommended?.offers[0].saving).toEqual({ kind: 'up_to', fils: 2000 });
    // And a bound must not be summed into the platform total.
    expect(result.recommended?.bestSavingFils).toBeNull();
  });

  it('admits an uncapped percentage is unknowable', () => {
    const result = compare(
      input({ candidates: [platform('alpha', { offerModifiers: [percentOff(2000)] })] }),
    );

    expect(result.recommended?.offers[0].saving).toEqual({
      kind: 'unknown',
      reason: 'no_order_value',
    });
  });

  it('distinguishes "cannot say" from "saves nothing"', () => {
    const unknown = compare(
      input({ candidates: [platform('alpha', { offerModifiers: [percentOff(2000)] })] }),
    );
    const nothing = compare(
      input({
        candidates: [
          platform('alpha', {
            fees: fees({ deliveryFeeFils: 0 }),
            offerModifiers: [freeDelivery()],
          }),
        ],
      }),
    );

    // Free delivery on a platform that never charged for delivery genuinely
    // saves zero. That is a different claim from not knowing, and the UI
    // renders them differently, so they must not collapse to the same value.
    expect(unknown.recommended?.bestSavingFils).toBeNull();
    expect(nothing.recommended?.bestSavingFils).toBe(0);
  });
});

describe('compare — stacking', () => {
  it('stacks savings that target different components', () => {
    const result = compare(
      input({
        candidates: [platform('alpha', { offerModifiers: [freeDelivery(), flatOff(300)] })],
      }),
    );

    // 500 off delivery and 300 off the order are different pockets: 800.
    expect(result.recommended?.bestSavingFils).toBe(800);
  });

  it('does NOT stack savings competing for the same component — the larger wins', () => {
    const result = compare(
      input({
        candidates: [platform('alpha', { offerModifiers: [flatOff(300), flatOff(700)] })],
      }),
    );

    expect(result.recommended?.bestSavingFils).toBe(700);
  });

  it('counts a held subscription benefit toward the saving', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', {
            offerModifiers: [flatOff(300)],
            heldSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
      }),
    );

    expect(result.recommended?.bestSavingFils).toBe(800);
  });

  it('ignores the benefits of a subscription the user does not hold', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', {
            offerModifiers: [flatOff(300)],
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
      }),
    );

    expect(result.recommended?.bestSavingFils).toBe(300);
  });
});

describe('compare — conditions are shown, never enforced', () => {
  it('shows an offer with a minimum spend rather than hiding it', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { offerModifiers: [flatOff(300, { minSpendFils: 100_000 })] }),
        ],
      }),
    );

    // There is no order value to test 100_000 against, so filtering on it would
    // be a guess. The condition rides on the card instead.
    expect(result.recommended?.offers[0].conditions.minSpendFils).toBe(100_000);
    expect(result.recommended?.bestSavingFils).toBe(300);
  });

  it('shows a first-order-only offer rather than hiding it', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { offerModifiers: [freeDelivery({ firstOrderOnly: true })] }),
        ],
      }),
    );

    // Nothing in the schema records whether this is a first order. The old
    // engine defaulted that to false and so hid every one of these.
    expect(result.recommended?.offers).toHaveLength(1);
    expect(result.recommended?.offers[0].conditions.firstOrderOnly).toBe(true);
  });

  it('shows a payment-bound offer but never counts it', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', {
            offerModifiers: [],
            offers: [
              offer({
                type: 'percent_off',
                saving: { kind: 'unknown', reason: 'payment_bound' },
                conditions: {
                  minSpendFils: null,
                  firstOrderOnly: false,
                  paymentMethodBound: 'Visa',
                },
              }),
            ],
          }),
        ],
      }),
    );

    expect(result.recommended?.offers[0].conditions.paymentMethodBound).toBe('Visa');
    expect(result.recommended?.bestSavingFils).toBeNull();
  });
});

describe('compare — upsell', () => {
  it('reports what an unheld subscription would add to this order', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', {
            offerModifiers: [flatOff(300)],
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
      }),
    );

    expect(result.upsells).toHaveLength(1);
    expect(result.upsells[0]).toMatchObject({
      subscriptionName: 'Alpha Plus',
      currentSavingFils: 300,
      hypotheticalSavingFils: 800,
      extraSavingFils: 500,
      subscriptionPriceFils: 3000,
      billingPeriod: 'monthly',
    });
  });

  it('flags when holding a subscription would change the recommendation', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { offerModifiers: [flatOff(600)] }),
          platform('beta', {
            offerModifiers: [flatOff(300)],
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
      }),
    );

    // beta with the benefit saves 800, beating alpha's 600.
    expect(result.recommended?.platformSlug).toBe('alpha');
    expect(result.upsells[0].wouldBecomeRecommended).toBe(true);
  });

  it('does not claim a subscription would win when it still loses', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', { offerModifiers: [flatOff(2000)] }),
          platform('beta', {
            offerModifiers: [flatOff(300)],
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
      }),
    );

    // 800 still loses to 2000.
    expect(result.upsells[0].wouldBecomeRecommended).toBe(false);
  });

  it('reports a zero gain truthfully when the benefit loses to an existing offer', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', {
            offerModifiers: [freeDelivery()],
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
      }),
    );

    // Both target delivery and do not stack, so the programme changes nothing.
    // Zero is the honest answer; suppressing it is the UI's call.
    expect(result.upsells[0].extraSavingFils).toBe(0);
  });

  it('does not offer an upsell for a platform that is unavailable', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', {
            listingAvailable: false,
            availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
          }),
        ],
      }),
    );

    expect(result.upsells).toEqual([]);
  });
});

describe('compare — invariants', () => {
  it('ranks deterministically when savings tie', () => {
    const ranked = (order: readonly string[]) =>
      compare(
        input({
          candidates: order.map((slug) =>
            platform(slug, {
              sortOrder: slug === 'alpha' ? 2 : 1,
              offerModifiers: [flatOff(300)],
            }),
          ),
        }),
      ).ranked.map((p) => p.platformSlug);

    // Equal savings, so sortOrder decides — and the answer must not depend on
    // the order candidates arrived in, or a passing test is a coin flip.
    expect(ranked(['alpha', 'beta'])).toEqual(['beta', 'alpha']);
    expect(ranked(['beta', 'alpha'])).toEqual(['beta', 'alpha']);
  });

  it('keeps every fils figure an integer', () => {
    const result = compare(
      input({
        candidates: [
          platform('alpha', {
            fees: fees({ deliveryFeeFils: 333 }),
            offerModifiers: [freeDelivery(), flatOff(777)],
          }),
        ],
      }),
    );

    expect(Number.isInteger(result.recommended?.bestSavingFils)).toBe(true);
  });

  it('does not mutate its inputs', () => {
    const candidates = [
      platform('alpha', {
        offerModifiers: [freeDelivery()],
        availableSubscriptions: [subscription({ benefits: [freeDelivery()] })],
      }),
    ];
    const before = JSON.stringify(candidates);

    compare({ candidates, defaultPlatformId: null });

    expect(JSON.stringify(candidates)).toBe(before);
  });
});
