/**
 * The engine's own types.
 *
 * Deliberately not the generated Supabase row types: those are nullable
 * everywhere (Postgres cannot prove NOT NULL through a view) and they change
 * shape whenever the schema does. An adapter in src/lib/queries/ narrows rows
 * into these once, so the arithmetic below never handles a null it did not ask
 * for.
 *
 * There is no basket and no order value. The app never learns what the user is
 * ordering or what it costs, so nothing here may assume a subtotal exists.
 */

/** Integer fils. 1 AED = 100 fils. Never a float. */
export type Fils = number;

/** Basis points. 500 = 5.00%. */
export type Bps = number;

/**
 * The three parts of a bill a discount can target.
 *
 * `order_value` is what the user pays for the food itself. We do not know that
 * number — that is the whole point of the offers-only model — which is exactly
 * why `target` matters: it is what decides whether a saving is computable.
 * A modifier targeting `delivery_fee` has a known base and yields an exact
 * figure; one targeting `order_value` or `service_fee` does not.
 */
export type BillComponent = 'order_value' | 'delivery_fee' | 'service_fee';

export type PlatformFees = {
  readonly deliveryFeeFils: Fils;
  readonly serviceFeeBps: Bps;
  readonly minOrderFils: Fils;
  readonly smallOrderFeeFils: Fils;
  readonly smallOrderThresholdFils: Fils;
};

/** Where a discount came from. Kept so the UI can say *why* something is cheap. */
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
 * A discount whose arithmetic we model, normalised so offers and subscription
 * benefits are the same shape. `target` is what makes by-component stacking
 * expressible: two modifiers on the same target compete, modifiers on
 * different targets combine.
 */
export type Modifier = ModifierBase &
  (
    | {
        readonly kind: 'percent_off';
        readonly target: 'order_value';
        readonly bps: Bps;
        readonly maxDiscountFils: Fils | null;
      }
    | {
        readonly kind: 'flat_off';
        readonly target: 'order_value';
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
 * What an offer saves, to the precision we can honestly claim.
 *
 * Three answers, not two, because "we don't know" and "at most X" are
 * different promises. A capped percentage cannot save more than its cap, which
 * is a real and useful bound even with no order value; an uncapped one gives
 * us nothing to say. Overstating a saving is the failure mode that costs
 * trust, so the vaguer answer is always the safe one.
 */
export type OfferSaving =
  | { readonly kind: 'exact'; readonly fils: Fils }
  | { readonly kind: 'up_to'; readonly fils: Fils }
  | {
      readonly kind: 'unknown';
      readonly reason: 'no_order_value' | 'not_modelled' | 'payment_bound';
    };

/**
 * The strings attached to an offer.
 *
 * These are shown, never used to hide the offer. With no order value there is
 * nothing to test `minSpendFils` against, and nothing in the schema records
 * whether this is the user's first order — so filtering on either would just
 * be guessing, and the old engine's guess silently hid every first-order
 * offer that existed.
 */
export type OfferConditions = {
  readonly minSpendFils: Fils | null;
  readonly firstOrderOnly: boolean;
  /** e.g. 'Visa'. Non-null means the saving is never computed. */
  readonly paymentMethodBound: string | null;
};

/**
 * Everything one offer card renders. The UI does no arithmetic of its own —
 * recomputing any of this in a component would be a second implementation that
 * could drift from the tested one.
 */
export type DisplayOffer = {
  readonly offerId: string;
  /** percent_off | flat_off | free_delivery | bogo | other. */
  readonly type: string;
  /**
   * `offers.title`. Null for the three derivable types — the app formats those
   * from type + value. Effectively required for bogo/other, which render blank
   * without it.
   */
  readonly title: string | null;
  /** bps for percent_off, fils for flat_off, null for the rest. */
  readonly value: number | null;
  readonly saving: OfferSaving;
  readonly conditions: OfferConditions;
  readonly termsText: string | null;
  readonly termsUrl: string | null;
  readonly code: string | null;
  /** The platform's published expiry, if it printed one. */
  readonly endsAt: string | null;
  /** Freshness, and user-visible: a three-week-old sighting is a weaker claim. */
  readonly lastSeenAt: string | null;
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
  /** Deterministic tiebreak when two platforms save the same. */
  readonly sortOrder: number;
  readonly listingAvailable: boolean;
  readonly fees: PlatformFees;
  /** Every live offer, computable or not. All of them render. */
  readonly offers: readonly DisplayOffer[];
  /**
   * The computable subset of `offers`, as arithmetic. Same underlying rows;
   * this is what the saving total is built from, while `offers` is what the
   * screen shows.
   */
  readonly offerModifiers: readonly Modifier[];
  /** Programmes the user HOLDS. Their benefits count toward the saving. */
  readonly heldSubscriptions: readonly SubscriptionOffer[];
  /** Programmes the user does NOT hold. Used only for upsell counterfactuals. */
  readonly availableSubscriptions: readonly SubscriptionOffer[];
  /** Every observation timestamp behind this candidate's data. */
  readonly capturedAts: readonly string[];
};

export type CompareInput = {
  readonly candidates: readonly PlatformCandidate[];
  /** Which app the user would have opened anyway. The counterfactual baseline. */
  readonly defaultPlatformId: string | null;
};

/** Why a platform's offers cannot be acted on at all. */
export type Ineligibility = { readonly kind: 'listing_unavailable' };

export type IneligiblePlatform = {
  readonly platformId: string;
  readonly platformSlug: string;
  readonly because: Ineligibility;
};

/**
 * One platform's offers, with the saving we can stand behind.
 *
 * No total, and no order value. Adding real fees to a guessed subtotal would
 * imply a precision this product does not have; `fees` is carried so the UI can
 * show delivery and service as their own line, which is also what gives
 * "free delivery" a number to cancel.
 */
export type PlatformOffers = {
  readonly platformId: string;
  readonly platformSlug: string;
  readonly fees: PlatformFees;
  readonly offers: readonly DisplayOffer[];
  /**
   * Exact savings only, summed across bill components. Null when nothing here
   * is computable — which is different from zero, and must stay different.
   */
  readonly bestSavingFils: Fils | null;
  readonly oldestCapturedAt: string | null;
};

export type PlatformOutcome =
  | { readonly status: 'available'; readonly platform: PlatformOffers }
  | { readonly status: 'unavailable'; readonly ineligible: IneligiblePlatform };

/**
 * "You do not hold this subscription, and holding it would save you something."
 *
 * Computed by re-running the same pure summary with one unheld programme added
 * to the held set — no separate arithmetic, so upsell numbers can never drift
 * from real ones.
 *
 * Only per-ORDER savings are computed. Any monthly figure needs an
 * order-frequency assumption this engine does not have, and
 * `subscriptionPriceFils` is nullable until the published price is captured —
 * so "it pays for itself" is not a claim the engine makes.
 */
export type UpsellOpportunity = {
  readonly platformId: string;
  readonly platformSlug: string;
  readonly subscriptionId: string;
  readonly subscriptionName: string;
  readonly currentSavingFils: Fils;
  readonly hypotheticalSavingFils: Fils;
  readonly extraSavingFils: Fils;
  /** The strongest signal there is — for the user and for a partner pitch. */
  readonly wouldBecomeRecommended: boolean;
  readonly subscriptionPriceFils: Fils | null;
  readonly billingPeriod: 'monthly' | 'annual' | null;
};

export type ComparisonResult = {
  /** Biggest computable saving first. Empty when no platform is available. */
  readonly ranked: readonly PlatformOffers[];
  readonly ineligible: readonly IneligiblePlatform[];
  /** `null` means no platform has a live offer at all. Callers must handle it. */
  readonly recommended: PlatformOffers | null;
  /** `null` when there is no default platform, or it could not be summarised. */
  readonly savingsVsDefaultFils: Fils | null;
  readonly defaultPlatformOffers: PlatformOffers | null;
  readonly upsells: readonly UpsellOpportunity[];
  /** Oldest observation behind any platform shown. Drives the freshness badge. */
  readonly oldestCapturedAt: string | null;
};
