import { applyBps, capDiscount } from './money';
import type { BillComponent, Fils, Modifier, OfferSaving, PlatformFees } from './types';

/**
 * How many fils this modifier removes from the component it targets, given
 * that component's current value.
 *
 * Only usable where we actually know that value — in practice the delivery
 * fee. The reduction can never exceed the component: an AED 30 discount on an
 * AED 20 fee removes 20, not 30.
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

/**
 * What this modifier saves, to the precision we can honestly claim.
 *
 * The single place the exact / bounded / unknown decision is made, so the rule
 * cannot drift between the engine and the adapter. It turns entirely on
 * whether the targeted component has a known value:
 *
 *   delivery_fee  — known from current_listings, so free delivery is exact.
 *   order_value   — unknown by design. A flat amount is still exact (the offer
 *                   states it outright); a percentage is not, though a cap
 *                   bounds it.
 *   service_fee   — a percentage OF the order value, so equally unknown.
 */
export function savingFor(modifier: Modifier, fees: PlatformFees): OfferSaving {
  switch (modifier.kind) {
    case 'flat_off':
      return { kind: 'exact', fils: modifier.amountFils };

    case 'free_delivery':
      return { kind: 'exact', fils: reductionFor(modifier, fees.deliveryFeeFils) };

    case 'percent_off':
      // A capped percentage cannot save more than its cap. That bound is real
      // and worth showing; an uncapped one leaves us nothing to say.
      return modifier.maxDiscountFils === null
        ? { kind: 'unknown', reason: 'no_order_value' }
        : { kind: 'up_to', fils: modifier.maxDiscountFils };

    case 'service_fee_waived':
    case 'service_fee_reduced':
      return { kind: 'unknown', reason: 'no_order_value' };
  }
}

const COMPONENTS: readonly BillComponent[] = ['order_value', 'delivery_fee', 'service_fee'];

/**
 * The total saving we can stand behind across every component.
 *
 * Modifiers targeting the SAME component do not stack — a 50%-off subscription
 * benefit and a 20%-off promo do not both come off; the better one wins.
 * Modifiers on DIFFERENT components do stack, which is what makes "your
 * Talabat Pro free delivery combines with this promo code" come out right. So:
 * best per component, summed across components.
 *
 * Only `exact` savings count. A bound cannot be summed without overstating the
 * total, which is the one direction of error this product cannot afford.
 *
 * Returns null, not zero, when nothing here is computable — "we cannot say"
 * and "saves nothing" are different claims and the UI renders them differently.
 */
export function bestExactSavingFils(
  modifiers: readonly Modifier[],
  fees: PlatformFees,
): Fils | null {
  let total = 0;
  let anyExact = false;

  for (const component of COMPONENTS) {
    let bestForComponent = 0;
    for (const modifier of modifiers) {
      if (modifier.target !== component) continue;
      const saving = savingFor(modifier, fees);
      if (saving.kind !== 'exact') continue;
      anyExact = true;
      if (saving.fils > bestForComponent) bestForComponent = saving.fils;
    }
    total += bestForComponent;
  }

  return anyExact ? total : null;
}
