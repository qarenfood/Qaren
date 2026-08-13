import { applyBps, capDiscount } from './money';
import type { BillComponent, Fils, Modifier } from './types';

/**
 * Is this modifier usable for this order at all?
 *
 * `minSpendFils` is measured against the item subtotal BEFORE any discount and
 * before fees — confirmed platform behaviour. The threshold is about the size
 * of the order you placed, not what you ended up paying, so one offer can never
 * disqualify another by shrinking the subtotal beneath it. Gated here rather
 * than in the caller so there is a single place to change if that ever differs.
 */
export function isEligible(
  modifier: Modifier,
  itemSubtotalFils: Fils,
  isFirstOrder: boolean,
): boolean {
  if (modifier.firstOrderOnly && !isFirstOrder) return false;
  if (modifier.minSpendFils !== null && itemSubtotalFils < modifier.minSpendFils) {
    return false;
  }
  return true;
}

/**
 * How many fils this modifier removes from the component it targets.
 *
 * `componentFils` is the current value of that component — the item subtotal
 * for discounts, the delivery fee for free-delivery, the computed service fee
 * for service-fee benefits. The reduction can never exceed the component: an
 * AED 30 discount on an AED 20 subtotal removes 20, not 30.
 */
export function reductionFor(modifier: Modifier, componentFils: Fils): Fils {
  const raw = rawReduction(modifier, componentFils);
  return Math.min(raw, componentFils);
}

function rawReduction(modifier: Modifier, componentFils: Fils): Fils {
  switch (modifier.kind) {
    case 'percent_off':
      return capDiscount(applyBps(componentFils, modifier.bps), modifier.maxDiscountFils);
    case 'flat_off':
      return modifier.amountFils;
    case 'free_delivery':
    case 'service_fee_waived':
      return componentFils;
    case 'service_fee_reduced':
      // The benefit replaces the platform's rate rather than discounting it,
      // so the reduction is whatever the difference turns out to be. A benefit
      // whose rate is worse than the platform's own saves nothing, not a
      // negative amount.
      return Math.max(0, componentFils - applyBps(componentFils, modifier.bps));
  }
}

export type ModifierWin = {
  readonly modifier: Modifier;
  readonly reductionFils: Fils;
};

/**
 * Pick the single best modifier for one component.
 *
 * Modifiers targeting the SAME component do not stack — a 50%-off subscription
 * benefit and a 20%-off promo do not both come off the subtotal; the better one
 * wins. Modifiers on DIFFERENT components do stack, which is handled by calling
 * this once per component. That split is what makes "your Talabat Pro free
 * delivery combines with this promo code" come out right.
 *
 * Ties resolve to the first modifier in input order, which is deterministic
 * because the caller passes offers before subscription benefits.
 */
export function bestModifierFor(
  component: BillComponent,
  modifiers: readonly Modifier[],
  componentFils: Fils,
  itemSubtotalFils: Fils,
  isFirstOrder: boolean,
): ModifierWin | null {
  let winner: ModifierWin | null = null;

  for (const modifier of modifiers) {
    if (modifier.target !== component) continue;
    if (!isEligible(modifier, itemSubtotalFils, isFirstOrder)) continue;

    const reductionFils = reductionFor(modifier, componentFils);
    if (reductionFils <= 0) continue;
    if (winner === null || reductionFils > winner.reductionFils) {
      winner = { modifier, reductionFils };
    }
  }

  return winner;
}
