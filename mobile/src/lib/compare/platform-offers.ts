import { bestExactSavingFils } from './modifiers';
import type {
  Modifier,
  PlatformCandidate,
  PlatformOutcome,
  SubscriptionOffer,
} from './types';

type SummaryOptions = {
  /**
   * Subscriptions to treat as held, overriding the candidate's own.
   * Used by the upsell path to ask "what if they also had this one?".
   */
  readonly subscriptionsOverride?: readonly SubscriptionOffer[];
};

/**
 * Summarise one platform. No ranking, no knowledge of other platforms.
 *
 * There is no bill to assemble here — that is the whole shape of the change.
 * The old `quotePlatform` walked a basket, priced it, applied discounts in a
 * fixed order and returned a total. With no order value there is no total to
 * return, so this reports two things instead: every live offer, and the
 * saving we can actually stand behind.
 *
 * Note what is deliberately NOT a reason to drop a platform. A minimum order,
 * a minimum spend, a first-order-only condition — all of those are terms to
 * show the user, not grounds to hide an offer they might well qualify for.
 * The only thing that removes a platform is its listing being unavailable,
 * which means the restaurant is not orderable there at all.
 */
export function summarisePlatform(
  candidate: PlatformCandidate,
  options: SummaryOptions = {},
): PlatformOutcome {
  const { platformId, platformSlug, fees } = candidate;

  if (!candidate.listingAvailable) {
    return {
      status: 'unavailable',
      ineligible: { platformId, platformSlug, because: { kind: 'listing_unavailable' } },
    };
  }

  const held = options.subscriptionsOverride ?? candidate.heldSubscriptions;
  // Offers first so ties inside the per-component comparison resolve to the
  // promo, which keeps output stable regardless of subscription ordering.
  const modifiers: readonly Modifier[] = [
    ...candidate.offerModifiers,
    ...held.flatMap((subscription) => subscription.benefits),
  ];

  return {
    status: 'available',
    platform: {
      platformId,
      platformSlug,
      fees,
      offers: candidate.offers,
      bestSavingFils: bestExactSavingFils(modifiers, fees),
      oldestCapturedAt: oldestOf(candidate.capturedAts),
    },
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
