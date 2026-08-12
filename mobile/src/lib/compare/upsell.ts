import { quotePlatform } from './quote';
import type {
  CompareInput,
  PlatformQuote,
  UpsellOpportunity,
} from './types';

/**
 * "You do not hold this subscription, and holding it would change this order."
 *
 * Implemented by re-running the same pure quote with one unheld programme added
 * to the held set — no separate arithmetic, so upsell numbers can never drift
 * from real ones.
 *
 * Two honesty rules, both of which exist because overstating a saving is the
 * failure mode that costs trust — the user clicks through and finds a worse
 * price, and a partner shown inflated numbers finds out eventually:
 *
 *   - A saving of 0 is a real answer and is returned as such. Under
 *     by-component stacking, a benefit that loses to an existing promo on the
 *     same component changes nothing. Suppressing it is the UI's decision.
 *   - Only per-ORDER savings are computed. Any monthly figure needs an
 *     order-frequency assumption this function does not have, and
 *     `subscriptionPriceFils` is nullable until the published price is
 *     captured — so "it pays for itself" is not a claim the engine makes.
 */
export function findUpsells(
  input: CompareInput,
  ranked: readonly PlatformQuote[],
  recommended: PlatformQuote | null,
): readonly UpsellOpportunity[] {
  const { basket, candidates, isFirstOrder } = input;
  const opportunities: UpsellOpportunity[] = [];

  for (const candidate of candidates) {
    if (candidate.availableSubscriptions.length === 0) continue;

    // A platform that cannot fulfil the basket at all is not made eligible by a
    // subscription — minimums and missing items are not discountable.
    const current = ranked.find((q) => q.platformId === candidate.platformId);
    if (current === undefined) continue;

    for (const subscription of candidate.availableSubscriptions) {
      const outcome = quotePlatform(basket, candidate, {
        isFirstOrder,
        subscriptionsOverride: [...candidate.heldSubscriptions, subscription],
      });
      if (outcome.status !== 'eligible') continue;

      const hypothetical = outcome.quote;
      const savingOnThisOrderFils = Math.max(
        0,
        current.totalFils - hypothetical.totalFils,
      );

      opportunities.push({
        platformId: candidate.platformId,
        platformSlug: candidate.platformSlug,
        subscriptionId: subscription.subscriptionId,
        subscriptionName: subscription.name,
        currentTotalFils: current.totalFils,
        hypotheticalTotalFils: hypothetical.totalFils,
        savingOnThisOrderFils,
        // The strongest form of the pitch: not "cheaper" but "this would become
        // your best option". Compared against the current winner's total, so a
        // platform that is already recommended can never claim it.
        wouldBecomeRecommended:
          recommended !== null &&
          recommended.platformId !== candidate.platformId &&
          hypothetical.totalFils < recommended.totalFils,
        subscriptionPriceFils: subscription.priceFils,
        billingPeriod: subscription.billingPeriod,
      });
    }
  }

  return opportunities.sort(
    (a, b) => b.savingOnThisOrderFils - a.savingOnThisOrderFils,
  );
}
