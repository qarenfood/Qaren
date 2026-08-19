import { summarisePlatform, oldestOf } from './platform-offers';
import { findUpsells } from './upsell';
import type {
  ComparisonResult,
  CompareInput,
  IneligiblePlatform,
  PlatformOffers,
} from './types';

/**
 * The only function the app calls.
 *
 * Pure: no clock, no randomness, no I/O. Freshness is reported rather than
 * judged — `oldestCapturedAt` comes back for the UI to decide how loudly to
 * caveat it. (The database does know the time: `current_offers` now filters out
 * offers past their published `ends_at`. That belongs there, not here, because
 * it is a property of the row rather than of this comparison.)
 */
export function compare(input: CompareInput): ComparisonResult {
  const { candidates, defaultPlatformId } = input;

  const available: PlatformOffers[] = [];
  const ineligible: IneligiblePlatform[] = [];

  for (const candidate of candidates) {
    const outcome = summarisePlatform(candidate);
    if (outcome.status === 'available') {
      available.push(outcome.platform);
    } else {
      ineligible.push(outcome.ineligible);
    }
  }

  const bySortOrder = new Map(candidates.map((c) => [c.platformId, c.sortOrder]));

  // Biggest saving first. A platform whose savings are all unknown ranks below
  // every platform with a real figure — not because it is worse, but because
  // we cannot claim it is better, and ordering it by a number we do not have
  // would be inventing one.
  //
  // The tiebreak is explicit: two platforms saving the same must rank in a
  // stable order or a passing test becomes a coin flip on input ordering.
  const ranked = [...available].sort((a, b) => {
    const aSaving = a.bestSavingFils;
    const bSaving = b.bestSavingFils;
    if (aSaving !== bSaving) {
      if (aSaving === null) return 1;
      if (bSaving === null) return -1;
      return bSaving - aSaving;
    }
    const orderDelta =
      (bySortOrder.get(a.platformId) ?? 0) - (bySortOrder.get(b.platformId) ?? 0);
    if (orderDelta !== 0) return orderDelta;
    return a.platformId.localeCompare(b.platformId);
  });

  // null, not a throw and not a sentinel: "no platform has a live offer" is a
  // real outcome, and typing it as nullable is what forces the UI to render
  // that state instead of crashing.
  const recommended = ranked.find((p) => p.offers.length > 0) ?? null;

  const defaultPlatformOffers =
    defaultPlatformId === null
      ? null
      : (ranked.find((p) => p.platformId === defaultPlatformId) ?? null);

  // The counterfactual: how much more the recommendation saves than the app the
  // user would have opened anyway. Null whenever either side is unknown — an
  // unknown baseline must not be reported as a zero difference.
  const savingsVsDefaultFils =
    defaultPlatformOffers === null ||
    recommended === null ||
    defaultPlatformOffers.bestSavingFils === null ||
    recommended.bestSavingFils === null
      ? null
      : recommended.bestSavingFils - defaultPlatformOffers.bestSavingFils;

  return {
    ranked,
    ineligible,
    recommended,
    savingsVsDefaultFils,
    defaultPlatformOffers,
    upsells: findUpsells(input, ranked, recommended),
    oldestCapturedAt: oldestOf(
      ranked.flatMap((p) => (p.oldestCapturedAt === null ? [] : [p.oldestCapturedAt])),
    ),
  };
}
