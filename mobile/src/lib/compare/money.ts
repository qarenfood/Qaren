import type { Bps, Fils } from './types';

/**
 * The entire rounding policy of the app lives in this function.
 *
 * Money is integer fils, but a percentage of an integer is not an integer:
 * 7.00% of 4650 fils is 325.5. Something has to decide, and the decision has
 * to be made in exactly one place or two call sites will disagree by a fil and
 * the totals will stop reconciling.
 *
 * Half-up (`Math.round`) is the choice. It is what a customer sees on a
 * receipt and what the platforms appear to do; it is not banker's rounding.
 */
export function applyBps(amountFils: Fils, bps: Bps): Fils {
  return Math.round((amountFils * bps) / 10_000);
}

/**
 * Clamp a discount to a cap.
 *
 * Every percent-off offer in the wild carries a cap ("20% off, max 20 AED").
 * Before `offers.max_discount_fils` existed the cap could only live in
 * `terms_text` as prose, so the engine would overstate the discount on large
 * baskets — and overstating a saving is the failure mode that costs trust,
 * because the user finds out at checkout.
 *
 * A `null` cap means uncapped or not yet captured, which is the honest reading
 * of any row predating the column.
 */
export function capDiscount(discountFils: Fils, maxDiscountFils: Fils | null): Fils {
  if (maxDiscountFils === null) return discountFils;
  return Math.min(discountFils, maxDiscountFils);
}

/** Never let a component go negative — a discount cannot pay the customer. */
export function clampToZero(amountFils: Fils): Fils {
  return Math.max(0, amountFils);
}
