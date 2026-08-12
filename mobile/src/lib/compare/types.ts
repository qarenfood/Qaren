/**
 * Input and output types for the comparison engine.
 *
 * These are the engine's OWN types — deliberately not the generated Supabase
 * row types. The `current_*` views type every column as nullable (Postgres
 * cannot prove NOT NULL through a view), so consuming them directly would push
 * null-checks for structurally-never-null fields deep into the arithmetic.
 * The adapter narrows once, at the boundary; everything below it is total.
 */

/** Integer fils. 1 AED = 100 fils. Never a float. */
export type Fils = number;

/** Basis points. 500 = 5.00%. */
export type Bps = number;

/** The four parts of a bill. Every discount targets exactly one of them. */
export type BillComponent = 'item_subtotal' | 'delivery_fee' | 'service_fee';

export type BasketLine = {
  readonly itemId: string;
  readonly qty: number;
};

export type PlatformFees = {
  readonly deliveryFeeFils: Fils;
  readonly serviceFeeBps: Bps;
  readonly minOrderFils: Fils;
  readonly smallOrderFeeFils: Fils;
  readonly smallOrderThresholdFils: Fils;
};

/** Where a discount came from. Kept so the UI can say *why* a price is low. */
export type ModifierSource =
  | { readonly kind: 'offer'; readonly offerId: string }
  | { readonly kind: 'subscription'; readonly subscriptionId: string };

type ModifierBase = {
  readonly source: ModifierSource;
  readonly minSpendFils: Fils | null;
  readonly firstOrderOnly: boolean;
  /** Human-readable, for the UI. Never parsed. */
  readonly label: string | null;
};

/**
 * A discount, normalised so offers and subscription benefits are the same
 * shape. `target` is what makes by-component stacking expressible: two
 * modifiers on the same target compete, modifiers on different targets combine.
 */
export type Modifier = ModifierBase &
  (
    | {
        readonly kind: 'percent_off';
        readonly target: 'item_subtotal';
        readonly bps: Bps;
        readonly maxDiscountFils: Fils | null;
      }
    | {
        readonly kind: 'flat_off';
        readonly target: 'item_subtotal';
        readonly amountFils: Fils;
      }
    | { readonly kind: 'free_delivery'; readonly target: 'delivery_fee' }
    | { readonly kind: 'service_fee_waived'; readonly target: 'service_fee' }
    | {
        readonly kind: 'service_fee_reduced';
        readonly target: 'service_fee';
        readonly bps: Bps;
      }
  );

/**
 * An offer whose arithmetic we deliberately do not model (bogo, other).
 * Surfaced to the UI so the user can see it exists; never silently guessed at.
 */
export type UnmodelledOffer = {
  readonly offerId: string;
  readonly type: string;
  readonly label: string | null;
};

/** A subscription programme the user could hold, for upsell. */
export type SubscriptionOffer = {
  readonly subscriptionId: string;
  readonly name: string;
  readonly priceFils: Fils | null;
  readonly billingPeriod: 'monthly' | 'annual' | null;
  readonly benefits: readonly Modifier[];
};

export type PlatformCandidate = {
  readonly platformId: string;
  readonly platformSlug: string;
  /** Deterministic tiebreak when two platforms cost the same. */
  readonly sortOrder: number;
  readonly listingAvailable: boolean;
  readonly fees: PlatformFees;
  /** itemId -> price. `null` means the platform does not carry the item. */
  readonly prices: ReadonlyMap<string, Fils | null>;
  /** Modifiers from live promotional offers. */
  readonly offerModifiers: readonly Modifier[];
  readonly unmodelledOffers: readonly UnmodelledOffer[];
  /** Programmes the user HOLDS. Their benefits apply to the real quote. */
  readonly heldSubscriptions: readonly SubscriptionOffer[];
  /** Programmes the user does NOT hold. Used only for upsell counterfactuals. */
  readonly availableSubscriptions: readonly SubscriptionOffer[];
  /** Every observation timestamp behind this candidate's data. */
  readonly capturedAts: readonly string[];
};

export type CompareInput = {
  readonly basket: readonly BasketLine[];
  readonly candidates: readonly PlatformCandidate[];
  /** Which app the user would have opened anyway. The counterfactual baseline. */
  readonly defaultPlatformId: string | null;
  readonly isFirstOrder: boolean;
};

/** Why a platform cannot fulfil the basket at all. */
export type Ineligibility =
  | { readonly kind: 'item_not_carried'; readonly itemId: string }
  | {
      readonly kind: 'below_minimum';
      readonly subtotalFils: Fils;
      readonly minOrderFils: Fils;
    }
  | { readonly kind: 'listing_unavailable' };

/** Which modifier won a given component, and what it saved. */
export type AppliedModifier = {
  readonly component: BillComponent;
  readonly source: ModifierSource;
  readonly label: string | null;
  readonly reductionFils: Fils;
};

/**
 * Every component kept separately, not just the total: the comparison screen
 * renders the breakdown, and recomputing it in the UI would be a second
 * implementation of this arithmetic that could drift.
 */
export type PlatformQuote = {
  readonly platformId: string;
  readonly platformSlug: string;
  readonly itemSubtotalFils: Fils;
  readonly discountFils: Fils;
  readonly serviceFeeFils: Fils;
  readonly deliveryFeeFils: Fils;
  readonly smallOrderFeeFils: Fils;
  readonly totalFils: Fils;
  readonly appliedModifiers: readonly AppliedModifier[];
  readonly unmodelledOffers: readonly UnmodelledOffer[];
  readonly oldestCapturedAt: string | null;
};

export type IneligiblePlatform = {
  readonly platformId: string;
  readonly platformSlug: string;
  readonly because: Ineligibility;
};

export type QuoteOutcome =
  | { readonly status: 'eligible'; readonly quote: PlatformQuote }
  | { readonly status: 'ineligible'; readonly ineligible: IneligiblePlatform };

/**
 * "You do not hold this subscription, and holding it would change this order."
 *
 * `savingOnThisOrderFils` is per-order and can legitimately be 0 — under
 * by-component stacking a benefit that loses to an existing promo on the same
 * component changes nothing. The zero is returned truthfully; suppressing it is
 * the UI's call. Any per-month figure needs an order-frequency assumption the
 * engine does not have and must not invent.
 */
export type UpsellOpportunity = {
  readonly platformId: string;
  readonly platformSlug: string;
  readonly subscriptionId: string;
  readonly subscriptionName: string;
  readonly currentTotalFils: Fils;
  readonly hypotheticalTotalFils: Fils;
  readonly savingOnThisOrderFils: Fils;
  /** The strongest signal there is — for the user and for a partner pitch. */
  readonly wouldBecomeRecommended: boolean;
  readonly subscriptionPriceFils: Fils | null;
  readonly billingPeriod: 'monthly' | 'annual' | null;
};

export type ComparisonResult = {
  /** Cheapest first. Empty when nothing can fulfil the basket. */
  readonly ranked: readonly PlatformQuote[];
  readonly ineligible: readonly IneligiblePlatform[];
  /** `null` means NO platform can fulfil this basket. Callers must handle it. */
  readonly recommended: PlatformQuote | null;
  /** `null` when there is no default platform, or it could not be quoted. */
  readonly savingsVsDefaultFils: Fils | null;
  readonly defaultPlatformQuote: PlatformQuote | null;
  readonly upsells: readonly UpsellOpportunity[];
  /** Oldest observation behind any quote used. Drives the freshness badge. */
  readonly oldestCapturedAt: string | null;
};
