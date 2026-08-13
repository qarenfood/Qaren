import { applyBps, clampToZero } from './money';
import { bestModifierFor } from './modifiers';
import type {
  AppliedModifier,
  BasketLine,
  Fils,
  Modifier,
  PlatformCandidate,
  QuoteOutcome,
  SubscriptionOffer,
} from './types';

type QuoteOptions = {
  readonly isFirstOrder: boolean;
  /**
   * Subscriptions to treat as held, overriding the candidate's own.
   * Used by the upsell path to ask "what if they also had this one?".
   */
  readonly subscriptionsOverride?: readonly SubscriptionOffer[];
};

/**
 * Price one platform. No ranking, no knowledge of other platforms.
 *
 * Order of operations, which is where the modelling decisions live:
 *   1. item subtotal from the basket
 *   2. best item_subtotal modifier (discounts)
 *   3. service fee computed from the DISCOUNTED subtotal
 *   4. best service_fee modifier
 *   5. delivery fee, then best delivery_fee modifier
 *   6. small-order fee, gated on the PRE-discount subtotal
 *
 * Step 3 is confirmed platform behaviour, not a guess: the service fee is
 * charged on what you actually pay for the items, so a discount shrinks it too.
 * It is computed in one place should a platform ever diverge.
 */
export function quotePlatform(
  basket: readonly BasketLine[],
  candidate: PlatformCandidate,
  options: QuoteOptions,
): QuoteOutcome {
  const { platformId, platformSlug, fees } = candidate;

  if (!candidate.listingAvailable) {
    return {
      status: 'ineligible',
      ineligible: { platformId, platformSlug, because: { kind: 'listing_unavailable' } },
    };
  }

  let itemSubtotalFils = 0;
  for (const line of basket) {
    const unitPrice = candidate.prices.get(line.itemId);
    // Absent from the map and explicitly null mean the same thing to a
    // customer: this platform cannot sell you that dish. Either way the whole
    // platform drops out rather than quoting a partial basket, which would be
    // comparing two different orders.
    if (unitPrice === undefined || unitPrice === null) {
      return {
        status: 'ineligible',
        ineligible: {
          platformId,
          platformSlug,
          because: { kind: 'item_not_carried', itemId: line.itemId },
        },
      };
    }
    itemSubtotalFils += unitPrice * line.qty;
  }

  const held = options.subscriptionsOverride ?? candidate.heldSubscriptions;
  // Offers first so that ties inside bestModifierFor resolve to the promo,
  // which keeps output stable regardless of subscription ordering.
  const modifiers: readonly Modifier[] = [
    ...candidate.offerModifiers,
    ...held.flatMap((subscription) => subscription.benefits),
  ];

  const applied: AppliedModifier[] = [];
  const { isFirstOrder } = options;

  const subtotalWin = bestModifierFor(
    'item_subtotal',
    modifiers,
    itemSubtotalFils,
    itemSubtotalFils,
    isFirstOrder,
  );
  const discountFils = subtotalWin?.reductionFils ?? 0;
  if (subtotalWin) applied.push(toApplied('item_subtotal', subtotalWin));

  const discountedSubtotalFils = clampToZero(itemSubtotalFils - discountFils);

  const baseServiceFeeFils = applyBps(discountedSubtotalFils, fees.serviceFeeBps);
  const serviceWin = bestModifierFor(
    'service_fee',
    modifiers,
    baseServiceFeeFils,
    itemSubtotalFils,
    isFirstOrder,
  );
  const serviceFeeFils = clampToZero(baseServiceFeeFils - (serviceWin?.reductionFils ?? 0));
  if (serviceWin) applied.push(toApplied('service_fee', serviceWin));

  const deliveryWin = bestModifierFor(
    'delivery_fee',
    modifiers,
    fees.deliveryFeeFils,
    itemSubtotalFils,
    isFirstOrder,
  );
  const deliveryFeeFils = clampToZero(
    fees.deliveryFeeFils - (deliveryWin?.reductionFils ?? 0),
  );
  if (deliveryWin) applied.push(toApplied('delivery_fee', deliveryWin));

  // Gated on the pre-discount subtotal: the small-order fee is about the size
  // of the order placed, not what was paid for it.
  const smallOrderFeeFils =
    itemSubtotalFils < fees.smallOrderThresholdFils ? fees.smallOrderFeeFils : 0;

  // Minimum order is a hard gate, checked against the pre-discount subtotal for
  // the same reason. A basket under the minimum cannot be ordered at any price,
  // so the platform is ineligible rather than merely expensive.
  if (itemSubtotalFils < fees.minOrderFils) {
    return {
      status: 'ineligible',
      ineligible: {
        platformId,
        platformSlug,
        because: {
          kind: 'below_minimum',
          subtotalFils: itemSubtotalFils,
          minOrderFils: fees.minOrderFils,
        },
      },
    };
  }

  return {
    status: 'eligible',
    quote: {
      platformId,
      platformSlug,
      itemSubtotalFils,
      discountFils,
      serviceFeeFils,
      deliveryFeeFils,
      smallOrderFeeFils,
      totalFils: discountedSubtotalFils + serviceFeeFils + deliveryFeeFils + smallOrderFeeFils,
      appliedModifiers: applied,
      unmodelledOffers: candidate.unmodelledOffers,
      oldestCapturedAt: oldestOf(candidate.capturedAts),
    },
  };
}

function toApplied(
  component: AppliedModifier['component'],
  win: { modifier: Modifier; reductionFils: Fils },
): AppliedModifier {
  return {
    component,
    source: win.modifier.source,
    label: win.modifier.label,
    reductionFils: win.reductionFils,
  };
}

/**
 * ISO 8601 timestamps in UTC sort correctly as strings, so no Date parsing —
 * which keeps this function clock-free and therefore trivially testable.
 */
export function oldestOf(timestamps: readonly string[]): string | null {
  if (timestamps.length === 0) return null;
  return timestamps.reduce((oldest, t) => (t < oldest ? t : oldest));
}
