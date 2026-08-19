/**
 * The engine's public surface.
 *
 * Everything here is pure: no React Native, no Supabase, no clock. That is
 * enforced by `no-restricted-imports` in eslint.config.js, not just by
 * convention — it is what lets this run under a plain test runner.
 */
export { compare } from './engine';
export { summarisePlatform } from './platform-offers';
export { parseBenefits, publishedBenefitSchema } from './benefits';
export { applyBps, capDiscount } from './money';
export { bestExactSavingFils, reductionFor, savingFor } from './modifiers';

export type {
  BillComponent,
  Bps,
  CompareInput,
  ComparisonResult,
  DisplayOffer,
  Fils,
  IneligiblePlatform,
  Ineligibility,
  Modifier,
  ModifierSource,
  OfferConditions,
  OfferSaving,
  PlatformCandidate,
  PlatformFees,
  PlatformOffers,
  PlatformOutcome,
  SubscriptionOffer,
  UpsellOpportunity,
} from './types';
