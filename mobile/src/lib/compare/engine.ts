import { quotePlatform, oldestOf } from './quote';
import { findUpsells } from './upsell';
import type {
  ComparisonResult,
  CompareInput,
  IneligiblePlatform,
  PlatformQuote,
} from './types';

/**
 * The only function the app calls.
 *
 * Pure: no clock, no randomness, no I/O. The schema makes the clock-free part
 * free — offers carry no expiry date (they die via an `offer_observations` row
 * with `is_live = false`), so nothing here needs to know what time it is.
 * `oldestCapturedAt` is returned for the UI to judge freshness against.
 */
export function compare(input: CompareInput): ComparisonResult {
  const { basket, candidates, defaultPlatformId, isFirstOrder } = input;

  const quotes: PlatformQuote[] = [];
  const ineligible: IneligiblePlatform[] = [];

  for (const candidate of candidates) {
    const outcome = quotePlatform(basket, candidate, { isFirstOrder });
    if (outcome.status === 'eligible') {
      quotes.push(outcome.quote);
    } else {
      ineligible.push(outcome.ineligible);
    }
  }

  const bySortOrder = new Map(candidates.map((c) => [c.platformId, c.sortOrder]));

  // Explicit tiebreak. Two platforms costing the same must rank in a stable
  // order or a passing test becomes a coin flip on input ordering.
  const ranked = [...quotes].sort((a, b) => {
    if (a.totalFils !== b.totalFils) return a.totalFils - b.totalFils;
    const orderDelta =
      (bySortOrder.get(a.platformId) ?? 0) - (bySortOrder.get(b.platformId) ?? 0);
    if (orderDelta !== 0) return orderDelta;
    return a.platformId.localeCompare(b.platformId);
  });

  // null, not a throw and not a sentinel: "no platform can fulfil this basket"
  // is a real outcome (every platform below its minimum order), and typing it
  // as nullable is what forces the UI to render that state instead of crashing.
  const recommended = ranked[0] ?? null;

  const defaultPlatformQuote =
    defaultPlatformId === null
      ? null
      : (ranked.find((q) => q.platformId === defaultPlatformId) ?? null);

  // The counterfactual: what the user would have paid by opening their usual
  // app. Null when there is no default or it could not be quoted — an unknown
  // baseline must not be reported as a zero saving.
  const savingsVsDefaultFils =
    defaultPlatformQuote === null || recommended === null
      ? null
      : defaultPlatformQuote.totalFils - recommended.totalFils;

  return {
    ranked,
    ineligible,
    recommended,
    savingsVsDefaultFils,
    defaultPlatformQuote,
    upsells: findUpsells(input, ranked, recommended),
    oldestCapturedAt: oldestOf(
      ranked.flatMap((q) => (q.oldestCapturedAt === null ? [] : [q.oldestCapturedAt])),
    ),
  };
}
