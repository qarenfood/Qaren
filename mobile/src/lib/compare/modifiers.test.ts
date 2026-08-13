import { describe, expect, it } from 'vitest';

import { freeDelivery, percentOff } from './fixtures';
import { bestModifierFor, isEligible, reductionFor } from './modifiers';
import type { Modifier } from './types';

describe('reductionFor', () => {
  it('applies a percentage', () => {
    expect(reductionFor(percentOff(2000), 10_000)).toBe(2000);
  });

  it('respects a cap that binds', () => {
    // 50% of 10000 is 5000, but the terms cap the discount at 3000. Without
    // max_discount_fils this returned 5000 and overstated the saving.
    expect(reductionFor(percentOff(5000, { maxDiscountFils: 3000 }), 10_000)).toBe(3000);
  });

  it('ignores a cap that does not bind', () => {
    expect(reductionFor(percentOff(2000, { maxDiscountFils: 5000 }), 10_000)).toBe(2000);
  });

  it('never reduces a component below zero', () => {
    const flat: Modifier = {
      kind: 'flat_off',
      target: 'item_subtotal',
      amountFils: 9999,
      source: { kind: 'offer', offerId: 'o-flat' },
      minSpendFils: null,
      firstOrderOnly: false,
      label: null,
    };
    expect(reductionFor(flat, 2000)).toBe(2000);
  });

  it('free delivery removes the whole delivery fee', () => {
    expect(reductionFor(freeDelivery(), 500)).toBe(500);
  });

  it('a service fee benefit worse than the platform rate saves nothing', () => {
    const worse: Modifier = {
      kind: 'service_fee_reduced',
      target: 'service_fee',
      bps: 10_000,
      source: { kind: 'subscription', subscriptionId: 's-1' },
      minSpendFils: null,
      firstOrderOnly: false,
      label: null,
    };
    expect(reductionFor(worse, 300)).toBe(0);
  });
});

describe('isEligible', () => {
  it('rejects when below min spend', () => {
    expect(isEligible(percentOff(2000, { minSpendFils: 5000 }), 4999, false)).toBe(false);
  });

  it('accepts at exactly min spend', () => {
    expect(isEligible(percentOff(2000, { minSpendFils: 5000 }), 5000, false)).toBe(true);
  });

  it('rejects a first-order-only offer on a repeat order', () => {
    expect(isEligible(freeDelivery({ firstOrderOnly: true }), 9999, false)).toBe(false);
  });

  it('accepts a first-order-only offer on a first order', () => {
    expect(isEligible(freeDelivery({ firstOrderOnly: true }), 9999, true)).toBe(true);
  });
});

describe('bestModifierFor', () => {
  it('picks the larger reduction when two target the same component', () => {
    const promo = percentOff(2000, { source: { kind: 'offer', offerId: 'o-promo' } });
    const perk = percentOff(5000, {
      source: { kind: 'subscription', subscriptionId: 's-pro' },
    });

    const win = bestModifierFor('item_subtotal', [promo, perk], 10_000, 10_000, false);

    expect(win?.reductionFils).toBe(5000);
    expect(win?.modifier.source).toEqual({ kind: 'subscription', subscriptionId: 's-pro' });
  });

  it('ignores modifiers targeting a different component', () => {
    const win = bestModifierFor('delivery_fee', [percentOff(5000)], 500, 10_000, false);
    expect(win).toBeNull();
  });

  it('ignores ineligible modifiers even when they would be larger', () => {
    const gated = percentOff(5000, { minSpendFils: 20_000 });
    const open = percentOff(1000);

    const win = bestModifierFor('item_subtotal', [gated, open], 10_000, 10_000, false);

    expect(win?.reductionFils).toBe(1000);
  });

  it('returns null when nothing applies', () => {
    expect(bestModifierFor('item_subtotal', [], 10_000, 10_000, false)).toBeNull();
  });
});
