import { describe, expect, it } from 'vitest';

import { fees, flatOff, freeDelivery, percentOff } from './fixtures';
import { bestExactSavingFils, reductionFor, savingFor } from './modifiers';
import type { Modifier } from './types';

const serviceFeeWaived: Modifier = {
  kind: 'service_fee_waived',
  target: 'service_fee',
  source: { kind: 'subscription', subscriptionId: 'sub-1' },
  minSpendFils: null,
  firstOrderOnly: false,
  label: null,
};

describe('reductionFor', () => {
  it('takes a percentage of the component it is given', () => {
    expect(reductionFor(percentOff(2000), 1000)).toBe(200);
  });

  it('applies the cap when it binds', () => {
    expect(reductionFor(percentOff(5000, { maxDiscountFils: 300 }), 1000)).toBe(300);
  });

  it('leaves a cap that does not bind alone', () => {
    expect(reductionFor(percentOff(1000, { maxDiscountFils: 300 }), 1000)).toBe(100);
  });

  it('never removes more than the component is worth', () => {
    // A 30 AED discount on a 20 AED fee removes 20, not 30.
    expect(reductionFor(flatOff(3000), 2000)).toBe(2000);
  });

  it('removes the whole fee for free delivery', () => {
    expect(reductionFor(freeDelivery(), 700)).toBe(700);
  });
});

describe('savingFor — what we can honestly claim', () => {
  it('is exact for a flat discount: the offer states the number', () => {
    expect(savingFor(flatOff(1250), fees())).toEqual({ kind: 'exact', fils: 1250 });
  });

  it('is exact for free delivery: the fee is known from current_listings', () => {
    expect(savingFor(freeDelivery(), fees({ deliveryFeeFils: 700 }))).toEqual({
      kind: 'exact',
      fils: 700,
    });
  });

  it('is a bound for a capped percentage — the cap is a ceiling, not a saving', () => {
    expect(savingFor(percentOff(2000, { maxDiscountFils: 2000 }), fees())).toEqual({
      kind: 'up_to',
      fils: 2000,
    });
  });

  it('is unknown for an uncapped percentage: a percentage of nothing is nothing', () => {
    expect(savingFor(percentOff(2000), fees())).toEqual({
      kind: 'unknown',
      reason: 'no_order_value',
    });
  });

  it('is unknown for a service-fee benefit, which is a percentage of the order value', () => {
    expect(savingFor(serviceFeeWaived, fees())).toEqual({
      kind: 'unknown',
      reason: 'no_order_value',
    });
  });
});

describe('bestExactSavingFils', () => {
  it('stacks the best saving on each component', () => {
    // Delivery and the order itself are different pockets.
    expect(bestExactSavingFils([freeDelivery(), flatOff(300)], fees())).toBe(800);
  });

  it('does not stack within a component — the larger wins', () => {
    expect(bestExactSavingFils([flatOff(300), flatOff(700)], fees())).toBe(700);
  });

  it('ignores savings it cannot pin down, however large they might be', () => {
    // Summing a bound would overstate the total, which is the one direction of
    // error this product cannot afford.
    expect(bestExactSavingFils([flatOff(300), percentOff(9000, { maxDiscountFils: 5000 })], fees())).toBe(300);
  });

  it('returns null when nothing is computable, not zero', () => {
    expect(bestExactSavingFils([percentOff(2000)], fees())).toBeNull();
    expect(bestExactSavingFils([], fees())).toBeNull();
  });

  it('returns zero when a saving is genuinely worth nothing', () => {
    // Free delivery where delivery was already free. "We cannot say" and
    // "saves nothing" are different claims and must not collapse.
    expect(bestExactSavingFils([freeDelivery()], fees({ deliveryFeeFils: 0 }))).toBe(0);
  });
});
