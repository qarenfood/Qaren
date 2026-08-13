import { describe, expect, it } from 'vitest';

import { applyBps, capDiscount, clampToZero } from './money';

describe('applyBps', () => {
  it.each([
    // The first two land exactly on .5, which is the only interesting case:
    // 4650 * 7% = 325.5 and 1050 * 5% = 52.5. Half-up gives 326 and 53; floor
    // would give 325 and 52. Change these expectations only by deciding to
    // change the rounding policy, never to make a failing test pass.
    [4650, 700, 326],
    [1050, 500, 53],
    // The rest are exact, and exist to show the arithmetic is otherwise plain.
    [10_000, 2000, 2000],
    [1000, 1000, 100],
    [1000, 0, 0],
    [0, 500, 0],
  ])('applyBps(%i, %i) === %i', (amount, bps, expected) => {
    expect(applyBps(amount, bps)).toBe(expected);
  });

  it('always returns an integer', () => {
    for (let amount = 0; amount < 500; amount += 7) {
      for (const bps of [1, 250, 333, 500, 700, 1999]) {
        expect(Number.isInteger(applyBps(amount, bps))).toBe(true);
      }
    }
  });
});

describe('capDiscount', () => {
  it('leaves the discount alone when there is no cap', () => {
    expect(capDiscount(5000, null)).toBe(5000);
  });

  it('clamps when the cap binds', () => {
    expect(capDiscount(5000, 3000)).toBe(3000);
  });

  it('leaves the discount alone when the cap does not bind', () => {
    expect(capDiscount(2000, 3000)).toBe(2000);
  });

  it('handles a cap of exactly the discount', () => {
    expect(capDiscount(2000, 2000)).toBe(2000);
  });
});

describe('clampToZero', () => {
  it('never returns a negative amount', () => {
    expect(clampToZero(-1)).toBe(0);
    expect(clampToZero(0)).toBe(0);
    expect(clampToZero(10)).toBe(10);
  });
});
