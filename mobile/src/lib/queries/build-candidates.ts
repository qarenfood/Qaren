import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/lib/database.types';

import { mapCandidates } from './candidate-mapping';
import type { BuildResult, ListingRow } from './candidate-mapping';

/**
 * Fetch everything the comparison engine needs for one restaurant and basket.
 *
 * This module is the boundary: it is allowed to know about Supabase, and the
 * engine is not. All reading goes through the `current_*` views rather than the
 * raw observation tables — the views resolve "newest observation per key" and
 * are `security_invoker`, so RLS is evaluated as the calling user.
 *
 * Every decision about how a row becomes an engine input lives in
 * `candidate-mapping.ts`, which is pure and separately tested. This file only
 * fetches.
 */

export type BuildCandidatesInput = {
  readonly restaurantId: string;
  readonly itemIds: readonly string[];
  /** Null for anonymous sessions — onboarding precedes auth. */
  readonly userId: string | null;
};

export type BuildCandidatesResult = BuildResult & {
  /** Set when a query failed. `candidates` is empty and must not be shown as "no results". */
  readonly error: string | null;
};

const EMPTY: BuildResult = { candidates: [], excluded: [], warnings: [] };

export async function buildCandidates(
  client: SupabaseClient<Database>,
  input: BuildCandidatesInput,
): Promise<BuildCandidatesResult> {
  const { data: listingRows, error: listingsError } = await client
    .from('listings')
    .select('id, platform_id, platforms(id, slug, name, sort_order, is_active)')
    .eq('restaurant_id', input.restaurantId);

  if (listingsError) return { ...EMPTY, error: listingsError.message };

  const listings: ListingRow[] = (listingRows ?? []).flatMap((row) => {
    const platform = row.platforms;
    if (platform === null || !platform.is_active) return [];
    return [
      {
        id: row.id,
        platformId: platform.id,
        platformSlug: platform.slug,
        platformName: platform.name,
        sortOrder: platform.sort_order,
      },
    ];
  });

  if (listings.length === 0) return { ...EMPTY, error: null };

  const listingIds = listings.map((l) => l.id);
  const platformIds = [...new Set(listings.map((l) => l.platformId))];

  // Independent reads, so issue them together rather than serially.
  const [current, prices, offers, subscriptions, held] = await Promise.all([
    client.from('current_listings').select('*').in('listing_id', listingIds),
    client
      .from('current_prices')
      .select('*')
      .in('listing_id', listingIds)
      .in('item_id', [...input.itemIds]),
    client.from('current_offers').select('*').in('platform_id', platformIds),
    client
      .from('subscriptions')
      .select('*')
      .in('platform_id', platformIds)
      .eq('is_active', true),
    fetchHeldSubscriptionIds(client, input.userId),
  ]);

  const failure =
    current.error?.message ??
    prices.error?.message ??
    offers.error?.message ??
    subscriptions.error?.message ??
    held.error;
  if (failure) return { ...EMPTY, error: failure };

  return {
    ...mapCandidates({
      listings,
      currentListings: current.data ?? [],
      currentPrices: prices.data ?? [],
      currentOffers: offers.data ?? [],
      subscriptions: subscriptions.data ?? [],
      heldSubscriptionIds: held.ids,
    }),
    error: null,
  };
}

/**
 * An anonymous user holds nothing, which is a real answer rather than a missing
 * one — every programme then shows up as upsell.
 */
async function fetchHeldSubscriptionIds(
  client: SupabaseClient<Database>,
  userId: string | null,
): Promise<{ ids: string[]; error: string | null }> {
  if (userId === null) return { ids: [], error: null };

  const { data, error } = await client
    .from('user_subscriptions')
    .select('subscription_id')
    .eq('user_id', userId);

  if (error) return { ids: [], error: error.message };
  return { ids: (data ?? []).map((row) => row.subscription_id), error: null };
}
