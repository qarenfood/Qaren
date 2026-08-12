/**
 * The comparison engine: which platform is cheapest for this basket, and why.
 *
 * Pure functions only — no React Native, no Supabase, no clock, no I/O. That
 * constraint is enforced by eslint (`no-restricted-imports` scoped to this
 * directory) and is what lets the whole module run under a plain test runner.
 *
 * Supabase rows are narrowed into these types by an adapter that lives OUTSIDE
 * this directory; nothing here knows the database exists.
 */

export { compare } from './engine';
export { quotePlatform } from './quote';
export { parseBenefits, publishedBenefitSchema } from './benefits';
export { applyBps, capDiscount } from './money';
export { bestModifierFor, isEligible, reductionFor } from './modifiers';

export type {
  AppliedModifier,
  BasketLine,
  BillComponent,
  Bps,
  CompareInput,
  ComparisonResult,
  Fils,
  IneligiblePlatform,
  Ineligibility,
  Modifier,
  ModifierSource,
  PlatformCandidate,
  PlatformFees,
  PlatformQuote,
  QuoteOutcome,
  SubscriptionOffer,
  UnmodelledOffer,
  UpsellOpportunity,
} from './types';
