/**
 * Builders for the engine's tests.
 *
 * The numbers here are fictional and chosen to be mentally checkable — they are
 * deliberately NOT copied from the seeded catalogue, so editing real data in
 * Studio can never turn this suite red. The live data is covered separately by
 * `npm run test:integration`.
 */
import { savingFor } from './modifiers';
import type {
  DisplayOffer,
  Fils,
  Modifier,
  PlatformCandidate,
  PlatformFees,
  SubscriptionOffer,
} from './types';

export const CAPTURED_AT = '2026-01-01T00:00:00.000Z';

/** Round fees so savings are checkable at a glance: delivery is 500. */
export function fees(over: Partial<PlatformFees> = {}): PlatformFees {
  return {
    deliveryFeeFils: 500,
    serviceFeeBps: 1000,
    minOrderFils: 0,
    smallOrderFeeFils: 0,
    smallOrderThresholdFils: 0,
    ...over,
  };
}

export function offer(over: Partial<DisplayOffer> = {}): DisplayOffer {
  return {
    offerId: 'o-1',
    type: 'other',
    title: 'An offer',
    value: null,
    saving: { kind: 'unknown', reason: 'not_modelled' },
    conditions: { minSpendFils: null, firstOrderOnly: false, paymentMethodBound: null },
    termsText: null,
    termsUrl: null,
    code: null,
    endsAt: null,
    lastSeenAt: CAPTURED_AT,
    ...over,
  };
}

/**
 * The display half of a modifier, so a test that sets `offerModifiers` gets a
 * matching `offers` entry for free. Keeping the two in step by hand in every
 * test is how a fixture starts describing a state the adapter cannot produce.
 */
function displayFor(modifier: Modifier, platformFees: PlatformFees): DisplayOffer {
  return offer({
    offerId: modifier.source.kind === 'offer' ? modifier.source.offerId : 'o-sub',
    type: modifier.kind,
    title: null,
    saving: savingFor(modifier, platformFees),
    conditions: {
      minSpendFils: modifier.minSpendFils,
      firstOrderOnly: modifier.firstOrderOnly,
      paymentMethodBound: null,
    },
  });
}

export function candidate(over: Partial<PlatformCandidate> = {}): PlatformCandidate {
  const resolvedFees = over.fees ?? fees();
  const offerModifiers = over.offerModifiers ?? [];
  return {
    platformId: 'p-alpha',
    platformSlug: 'alpha',
    sortOrder: 1,
    listingAvailable: true,
    capturedAts: [CAPTURED_AT],
    heldSubscriptions: [],
    availableSubscriptions: [],
    ...over,
    fees: resolvedFees,
    offerModifiers,
    // Derived unless the test says otherwise, so the computable offers and the
    // displayed ones cannot silently disagree.
    offers: over.offers ?? offerModifiers.map((m) => displayFor(m, resolvedFees)),
  };
}

/** `platform('alpha', { offerModifiers: [percentOff(2000)] })` reads as one fact. */
export function platform(
  slug: string,
  over: Partial<PlatformCandidate> = {},
): PlatformCandidate {
  return candidate({ platformId: `p-${slug}`, platformSlug: slug, ...over });
}

export function subscription(over: Partial<SubscriptionOffer> = {}): SubscriptionOffer {
  return {
    subscriptionId: 'sub-plus',
    name: 'Alpha Plus',
    priceFils: 3000,
    billingPeriod: 'monthly',
    benefits: [],
    ...over,
  };
}

export function percentOff(bps: number, over: Partial<Modifier> = {}): Modifier {
  return {
    kind: 'percent_off',
    target: 'order_value',
    bps,
    maxDiscountFils: null,
    source: { kind: 'offer', offerId: 'o-percent' },
    minSpendFils: null,
    firstOrderOnly: false,
    label: null,
    ...over,
  } as Modifier;
}

export function flatOff(amountFils: Fils, over: Partial<Modifier> = {}): Modifier {
  return {
    kind: 'flat_off',
    target: 'order_value',
    amountFils,
    source: { kind: 'offer', offerId: 'o-flat' },
    minSpendFils: null,
    firstOrderOnly: false,
    label: null,
    ...over,
  } as Modifier;
}

export function freeDelivery(over: Partial<Modifier> = {}): Modifier {
  return {
    kind: 'free_delivery',
    target: 'delivery_fee',
    source: { kind: 'offer', offerId: 'o-free-delivery' },
    minSpendFils: null,
    firstOrderOnly: false,
    label: null,
    ...over,
  } as Modifier;
}
