import { parseBenefits } from '@/lib/compare';
import type {
  Fils,
  Modifier,
  PlatformCandidate,
  PlatformFees,
  SubscriptionOffer,
  UnmodelledOffer,
} from '@/lib/compare';
import type { Tables } from '@/lib/database.types';

/**
 * Pure mapping from Supabase rows to engine inputs.
 *
 * Split from the querying in `build-candidates.ts` so every decision below can
 * be unit-tested with hand-written rows, no network and no client. The engine
 * itself may not import Supabase at all; this module is the one place that
 * knows both shapes.
 *
 * The `current_*` views type every column as nullable because Postgres cannot
 * prove NOT NULL through a view. Narrowing those nulls, once, is most of what
 * this file does.
 */

export type CurrentListingRow = Tables<'current_listings'>;
export type CurrentPriceRow = Tables<'current_prices'>;
export type CurrentOfferRow = Tables<'current_offers'>;
export type SubscriptionRow = Tables<'subscriptions'>;

/** A `listings` row with the platform identity it points at. */
export type ListingRow = {
  readonly id: string;
  readonly platformId: string;
  readonly platformSlug: string;
  readonly platformName: string;
  readonly sortOrder: number;
};

/**
 * Why a platform could not be quoted for lack of DATA — distinct from the
 * engine's `Ineligibility`, which means the order cannot be placed there.
 * "We don't know Deliveroo's delivery fee" and "your basket is under Talabat's
 * minimum" are different sentences to show a user, so they stay different types.
 */
export type DataGap =
  | { readonly kind: 'no_fee_observation' }
  | { readonly kind: 'fee_component_missing'; readonly column: string };

export type ExcludedPlatform = {
  readonly platformId: string;
  readonly platformSlug: string;
  readonly reason: DataGap;
};

export type BuildResult = {
  readonly candidates: readonly PlatformCandidate[];
  readonly excluded: readonly ExcludedPlatform[];
  /** Curated-data problems worth surfacing to whoever maintains the catalogue. */
  readonly warnings: readonly string[];
};

export type MapCandidatesInput = {
  readonly listings: readonly ListingRow[];
  readonly currentListings: readonly CurrentListingRow[];
  readonly currentPrices: readonly CurrentPriceRow[];
  readonly currentOffers: readonly CurrentOfferRow[];
  readonly subscriptions: readonly SubscriptionRow[];
  readonly heldSubscriptionIds: readonly string[];
};

export function mapCandidates(input: MapCandidatesInput): BuildResult {
  const candidates: PlatformCandidate[] = [];
  const excluded: ExcludedPlatform[] = [];
  const warnings: string[] = [];

  const feesByListing = new Map(
    input.currentListings.flatMap((row) => (row.listing_id ? [[row.listing_id, row]] : [])),
  );

  for (const listing of input.listings) {
    const feeRow = feesByListing.get(listing.id);
    if (feeRow === undefined) {
      excluded.push({
        platformId: listing.platformId,
        platformSlug: listing.platformSlug,
        reason: { kind: 'no_fee_observation' },
      });
      continue;
    }

    const fees = mapFees(feeRow, warnings, listing.platformSlug);
    if ('missingColumn' in fees) {
      excluded.push({
        platformId: listing.platformId,
        platformSlug: listing.platformSlug,
        reason: { kind: 'fee_component_missing', column: fees.missingColumn },
      });
      continue;
    }

    const priceRows = input.currentPrices.filter((row) => row.listing_id === listing.id);
    const offers = mapOffers(input.currentOffers, listing, warnings);
    const subs = mapSubscriptions(
      input.subscriptions.filter((s) => s.platform_id === listing.platformId),
      input.heldSubscriptionIds,
      warnings,
    );

    candidates.push({
      platformId: listing.platformId,
      platformSlug: listing.platformSlug,
      sortOrder: listing.sortOrder,
      listingAvailable: feeRow.is_available ?? true,
      fees: fees.value,
      prices: mapPrices(priceRows),
      offerModifiers: offers.modifiers,
      unmodelledOffers: offers.unmodelled,
      heldSubscriptions: subs.held,
      availableSubscriptions: subs.available,
      capturedAts: [
        ...(feeRow.captured_at === null ? [] : [feeRow.captured_at]),
        ...priceRows.flatMap((row) => (row.captured_at === null ? [] : [row.captured_at])),
      ],
    });
  }

  return { candidates, excluded, warnings };
}

/**
 * The nullability rule, stated once:
 *
 *   Fees that ADD to the total must be present, or we cannot quote honestly.
 *   Gates that only RESTRICT default to permissive.
 *
 * Defaulting a missing delivery fee to zero would show a platform as cheaper
 * than it is and send the user somewhere worse — the one direction of error
 * this product cannot afford. A missing `min_order_fils`, by contrast, only
 * means "no minimum known", which cannot mislead anyone about price.
 */
function mapFees(
  row: CurrentListingRow,
  warnings: string[],
  platformSlug: string,
): { value: PlatformFees } | { missingColumn: string } {
  if (row.delivery_fee_fils === null) return { missingColumn: 'delivery_fee_fils' };
  if (row.service_fee_bps === null) return { missingColumn: 'service_fee_bps' };

  // The small-order pair is meaningful only together. Both absent is the common
  // and honest case: the platform has no such fee. One without the other is
  // incomplete curation, so it is reported and treated as no fee rather than
  // guessed at in either direction.
  const hasFee = row.small_order_fee_fils !== null;
  const hasThreshold = row.small_order_threshold_fils !== null;
  if (hasFee !== hasThreshold) {
    warnings.push(
      `${platformSlug}: small-order fee and threshold must be set together; ignoring both.`,
    );
  }
  const smallOrderPairUsable = hasFee && hasThreshold;

  return {
    value: {
      deliveryFeeFils: row.delivery_fee_fils,
      serviceFeeBps: row.service_fee_bps,
      minOrderFils: row.min_order_fils ?? 0,
      smallOrderFeeFils: smallOrderPairUsable ? (row.small_order_fee_fils ?? 0) : 0,
      smallOrderThresholdFils: smallOrderPairUsable
        ? (row.small_order_threshold_fils ?? 0)
        : 0,
    },
  };
}

function mapPrices(rows: readonly CurrentPriceRow[]): ReadonlyMap<string, Fils | null> {
  const prices = new Map<string, Fils | null>();
  for (const row of rows) {
    if (row.item_id === null) continue;
    // An unavailable row and a null price mean the same thing to a customer:
    // this platform will not sell you that dish today.
    prices.set(row.item_id, row.is_available === false ? null : row.price_fils);
  }
  return prices;
}

function mapOffers(
  rows: readonly CurrentOfferRow[],
  listing: ListingRow,
  warnings: string[],
): { modifiers: Modifier[]; unmodelled: UnmodelledOffer[] } {
  const modifiers: Modifier[] = [];
  const unmodelled: UnmodelledOffer[] = [];

  for (const row of rows) {
    // A null listing_id means platform-wide; otherwise it must be this listing.
    if (row.platform_id !== listing.platformId) continue;
    if (row.listing_id !== null && row.listing_id !== listing.id) continue;
    if (row.id === null || row.type === null) continue;

    const offerId = row.id;
    const label = row.terms_text;
    const flag = (why: string) => {
      unmodelled.push({ offerId, type: row.type ?? 'unknown', label });
      if (why.length > 0) warnings.push(`${listing.platformSlug} offer ${offerId}: ${why}`);
    };

    // A payment-bound offer ("Visa only") is real but conditional on how the
    // user pays, which the engine has no way to know. Computing it would
    // overstate the saving for everyone else — so it is surfaced to the UI and
    // deliberately left out of the arithmetic.
    if (row.payment_method_bound !== null) {
      flag('');
      continue;
    }

    const base = {
      source: { kind: 'offer', offerId } as const,
      minSpendFils: row.min_spend_fils,
      firstOrderOnly: row.first_order_only ?? false,
      label,
    };

    switch (row.type) {
      case 'percent_off':
        if (row.value === null) {
          flag('percent_off with no value');
          break;
        }
        modifiers.push({
          ...base,
          kind: 'percent_off',
          target: 'item_subtotal',
          bps: row.value,
          maxDiscountFils: row.max_discount_fils,
        });
        break;

      case 'flat_off':
        if (row.value === null) {
          flag('flat_off with no value');
          break;
        }
        modifiers.push({
          ...base,
          kind: 'flat_off',
          target: 'item_subtotal',
          amountFils: row.value,
        });
        break;

      case 'free_delivery':
        modifiers.push({ ...base, kind: 'free_delivery', target: 'delivery_fee' });
        break;

      // bogo needs item-level logic; `other` is by definition unmodelled. Both
      // are shown to the user rather than silently dropped or guessed at.
      default:
        flag('');
        break;
    }
  }

  return { modifiers, unmodelled };
}

function mapSubscriptions(
  rows: readonly SubscriptionRow[],
  heldIds: readonly string[],
  warnings: string[],
): { held: SubscriptionOffer[]; available: SubscriptionOffer[] } {
  const held: SubscriptionOffer[] = [];
  const available: SubscriptionOffer[] = [];

  for (const row of rows) {
    if (!row.is_active) continue;

    const parsed = parseBenefits(row.id, row.published_benefit_json);
    if (!parsed.ok) {
      // Curated-data breakage degrades one platform's accuracy; it must never
      // take down a comparison the user is waiting on.
      warnings.push(`subscription ${row.name}: unreadable benefits — ${parsed.error}`);
      continue;
    }

    const offer: SubscriptionOffer = {
      subscriptionId: row.id,
      name: row.name,
      priceFils: row.price_fils,
      billingPeriod: toBillingPeriod(row.billing_period),
      benefits: parsed.modifiers,
    };

    (heldIds.includes(row.id) ? held : available).push(offer);
  }

  return { held, available };
}

/**
 * `billing_period` is `text` with a check constraint, so the generated type is
 * `string | null` and the constraint is invisible to TypeScript. Anything
 * unexpected becomes null rather than being trusted through.
 */
function toBillingPeriod(value: string | null): 'monthly' | 'annual' | null {
  return value === 'monthly' || value === 'annual' ? value : null;
}
