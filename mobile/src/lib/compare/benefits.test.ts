import { describe, expect, it } from 'vitest';

import { parseBenefits } from './benefits';

describe('parseBenefits', () => {
  it('parses a capped percentage benefit', () => {
    const result = parseBenefits('sub-1', {
      version: 1,
      benefits: [
        { kind: 'percent_off', bps: 5000, max_discount_fils: 3000, min_spend_fils: 2000 },
      ],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.modifiers[0]).toEqual({
      kind: 'percent_off',
      target: 'item_subtotal',
      bps: 5000,
      maxDiscountFils: 3000,
      minSpendFils: 2000,
      firstOrderOnly: false,
      label: null,
      source: { kind: 'subscription', subscriptionId: 'sub-1' },
    });
  });

  it('defaults the optional terms rather than demanding them of curators', () => {
    const result = parseBenefits('sub-1', {
      version: 1,
      benefits: [{ kind: 'free_delivery' }],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.modifiers[0]).toMatchObject({
      kind: 'free_delivery',
      target: 'delivery_fee',
      minSpendFils: null,
      firstOrderOnly: false,
    });
  });

  it.each([
    ['not an object', 'nonsense'],
    ['missing version', { benefits: [] }],
    ['unknown benefit kind', { version: 1, benefits: [{ kind: 'mystery_perk' }] }],
    ['negative fils', { version: 1, benefits: [{ kind: 'flat_off', amount_fils: -5 }] }],
    ['bps out of range', { version: 1, benefits: [{ kind: 'percent_off', bps: 20000 }] }],
    ['float fils', { version: 1, benefits: [{ kind: 'flat_off', amount_fils: 12.5 }] }],
  ])('rejects %s without throwing', (_label, raw) => {
    const result = parseBenefits('sub-1', raw);

    // The contract that matters: a malformed curated row degrades one
    // platform's accuracy, it does not take down a comparison the user is
    // waiting on. So this returns a result, never an exception.
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.length).toBeGreaterThan(0);
  });

  it('rejects a future version rather than guessing at its shape', () => {
    const result = parseBenefits('sub-1', { version: 2, benefits: [] });
    expect(result.ok).toBe(false);
  });
});
