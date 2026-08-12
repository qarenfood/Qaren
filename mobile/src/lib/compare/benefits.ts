import { z } from 'zod';

import type { Modifier } from './types';

/**
 * `subscriptions.published_benefit_json` is untyped `jsonb` carrying the
 * comment "engine reads this". This file is what makes that safe.
 *
 * Versioned from the start: subscription terms change, and a `version` field is
 * far cheaper to add now than to retrofit onto rows already in the database.
 */

const fils = z.number().int().nonnegative();
const bps = z.number().int().min(0).max(10_000);

const benefitBase = {
  min_spend_fils: fils.nullable().default(null),
  first_order_only: z.boolean().default(false),
  label: z.string().nullable().default(null),
};

const benefitSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('percent_off'),
    bps,
    max_discount_fils: fils.nullable().default(null),
    ...benefitBase,
  }),
  z.object({ kind: z.literal('flat_off'), amount_fils: fils, ...benefitBase }),
  z.object({ kind: z.literal('free_delivery'), ...benefitBase }),
  z.object({ kind: z.literal('service_fee_waived'), ...benefitBase }),
  z.object({ kind: z.literal('service_fee_reduced'), bps, ...benefitBase }),
]);

export const publishedBenefitSchema = z.object({
  version: z.literal(1),
  benefits: z.array(benefitSchema),
});

export type PublishedBenefit = z.infer<typeof publishedBenefitSchema>;

export type ParseBenefitsResult =
  | { readonly ok: true; readonly modifiers: readonly Modifier[] }
  | { readonly ok: false; readonly error: string };

/**
 * Parse one subscription's benefit JSON into engine modifiers.
 *
 * Returns a result rather than throwing, and callers are expected to treat a
 * failure as "this subscription contributes nothing" and carry on. A malformed
 * row is curated-data breakage: it should degrade one platform's accuracy, not
 * take down a comparison the user is waiting on.
 */
export function parseBenefits(subscriptionId: string, raw: unknown): ParseBenefitsResult {
  const parsed = publishedBenefitSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: z.prettifyError(parsed.error) };
  }

  const modifiers = parsed.data.benefits.map((benefit): Modifier => {
    const base = {
      source: { kind: 'subscription', subscriptionId } as const,
      minSpendFils: benefit.min_spend_fils,
      firstOrderOnly: benefit.first_order_only,
      label: benefit.label,
    };

    switch (benefit.kind) {
      case 'percent_off':
        return {
          ...base,
          kind: 'percent_off',
          target: 'item_subtotal',
          bps: benefit.bps,
          maxDiscountFils: benefit.max_discount_fils,
        };
      case 'flat_off':
        return {
          ...base,
          kind: 'flat_off',
          target: 'item_subtotal',
          amountFils: benefit.amount_fils,
        };
      case 'free_delivery':
        return { ...base, kind: 'free_delivery', target: 'delivery_fee' };
      case 'service_fee_waived':
        return { ...base, kind: 'service_fee_waived', target: 'service_fee' };
      case 'service_fee_reduced':
        return {
          ...base,
          kind: 'service_fee_reduced',
          target: 'service_fee',
          bps: benefit.bps,
        };
    }
  });

  return { ok: true, modifiers };
}
