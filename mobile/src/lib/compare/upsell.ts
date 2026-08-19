import { summarisePlatform } from './platform-offers';
import type { CompareInput, PlatformOffers, UpsellOpportunity } from './types';

/**
 * "You do not hold this subscription, and holding it would save you more."
 *
 * Implemented by re-running the same pure summary with one unheld programme
 * added to the held set — no separate arithmetic, so upsell numbers can never
 * drift from real ones.
 *
 * Two honesty rules, both of which exist because overstating a saving is the
 * failure mode that costs trust — the user clicks through and finds nothing
 * better, and a partner shown inflated numbers finds out eventually:
 *
 *   - A saving of 0 is a real answer and is returned as such. Under
 *     by-component stacking, a benefit that loses to an existing promo on the
 *     same component changes nothing, and a benefit whose saving we cannot
 *     compute at all (anything touching the order value) adds nothing we are
 *     willing to claim. Suppressing those is the UI's decision, not this
 *     function's.
 *   - Only per-ORDER savings are computed. Any monthly figure needs an
 *     order-frequency assumption this function does not have, and
 *     `subscriptionPriceFils` is nullable until the published price is
 *     captured — so "it pays for itself" is not a claim the engine makes.
 */
export function findUpsells(
  input: CompareInput,
  ranked: readonly PlatformOffers[],
  recommended: PlatformOffers | null,
): readonly UpsellOpportunity[] {
  const { candidates } = input;
  const opportunities: UpsellOpportunity[] = [];

  for (const candidate of candidates) {
    if (candidate.availableSubscriptions.length === 0) continue;

    // A platform whose listing is unavailable is not made orderable by a
    // subscription.
    const current = ranked.find((p) => p.platformId === candidate.platformId);
    if (current === undefined) continue;

    const currentSavingFils = current.bestSavingFils ?? 0;

    for (const subscription of candidate.availableSubscriptions) {
      const outcome = summarisePlatform(candidate, {
        subscriptionsOverride: [...candidate.heldSubscriptions, subscription],
      });
      if (outcome.status !== 'available') continue;

      const hypotheticalSavingFils = outcome.platform.bestSavingFils ?? 0;

      opportunities.push({
        platformId: candidate.platformId,
        platformSlug: candidate.platformSlug,
        subscriptionId: subscription.subscriptionId,
        subscriptionName: subscription.name,
        currentSavingFils,
        hypotheticalSavingFils,
        extraSavingFils: Math.max(0, hypotheticalSavingFils - currentSavingFils),
        // The strongest form of the pitch: not "saves more" but "this would
        // become your best option". Compared against the current winner, so a
        // platform that is already recommended can never claim it.
        wouldBecomeRecommended:
          recommended !== null &&
          recommended.platformId !== candidate.platformId &&
          hypotheticalSavingFils > (recommended.bestSavingFils ?? 0),
        subscriptionPriceFils: subscription.priceFils,
        billingPeriod: subscription.billingPeriod,
      });
    }
  }

  return opportunities.sort((a, b) => b.extraSavingFils - a.extraSavingFils);
}
