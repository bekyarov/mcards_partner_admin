import { z } from 'zod';
import { ProviderCommandInvariantError } from './provider-command';

export const gatedProviderIntentKinds = [
  'marketer_assignment',
  'currency_restrictions',
  'round_up',
] as const;
export type GatedProviderIntentKind =
  (typeof gatedProviderIntentKinds)[number];

export const gatedProviderIntentStatuses = [
  'requested',
  'approved',
  'rejected',
  'blocked',
  'superseded',
] as const;
export type GatedProviderIntentStatus =
  (typeof gatedProviderIntentStatuses)[number];

const safeText = (maximum: number) => z.string().trim().min(1).max(maximum);
const uniqueUuids = z
  .array(z.uuid())
  .max(100)
  .refine((values) => new Set(values.map((value) => value.toLowerCase())).size === values.length, {
    message: 'Provider identities cannot repeat',
  });

const marketerOperationSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('create'),
      distributorId: z.uuid(),
      cardAssignmentMode: safeText(100),
    })
    .strict(),
  z
    .object({
      action: z.literal('update'),
      assignmentId: z.uuid(),
      cardAssignmentMode: safeText(100),
    })
    .strict(),
  z.object({ action: z.literal('remove'), assignmentId: z.uuid() }).strict(),
  z
    .object({
      action: z.literal('update_syndication_settings'),
      assignmentMode: safeText(100),
    })
    .strict(),
]);

export const marketerAssignmentIntentSchema = z
  .object({
    featureId: z.uuid(),
    syndicationId: z.uuid(),
    marketerId: z.uuid(),
    operation: marketerOperationSchema,
    selectedCardIds: uniqueUuids.default([]),
  })
  .strict()
  .superRefine((value, context) => {
    if (
      value.operation.action === 'remove'
      && value.selectedCardIds.length > 0
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Assignment removal cannot add selected cards',
      });
    }
  });

const restrictionRuleSchema = z
  .object({
    restrictionType: z.enum([
      'location_restriction',
      'location_group_restriction',
      'merchant_trade_name_restriction',
      'mcc_restriction',
      'google_place_id_restriction',
    ]),
    matchFilter: z.enum(['allow', 'disallow']),
    value: safeText(240),
    identifierType: z
      .enum(['uuid', 'originator_identifier', 'namespace'])
      .optional(),
  })
  .strict();

export const currencyRestrictionIntentSchema = z
  .object({
    currencyId: z.uuid(),
    rules: z.array(restrictionRuleSchema).min(1).max(500),
    precedenceState: z.literal('unresolved'),
  })
  .strict();

const roundUpDesiredSchema = z
  .object({
    enabled: z.boolean(),
    roundingMode: safeText(100).optional(),
    increment: z.number().finite().positive().optional(),
    feePercentage: z.number().finite().min(0).max(100).optional(),
    cap: z.number().finite().positive().optional(),
  })
  .strict();

export const roundUpIntentSchema = z.discriminatedUnion('scope', [
  z
    .object({
      scope: z.literal('program'),
      distributorCardId: z.uuid(),
      desired: roundUpDesiredSchema,
      accountingPolicyState: z.literal('unresolved'),
    })
    .strict(),
  z
    .object({
      scope: z.literal('card'),
      distributorCardId: z.uuid(),
      cardholderId: z.uuid(),
      cardId: z.uuid(),
      desired: roundUpDesiredSchema,
      accountingPolicyState: z.literal('unresolved'),
    })
    .strict(),
]);

export type MarketerAssignmentIntent = z.infer<
  typeof marketerAssignmentIntentSchema
>;
export type CurrencyRestrictionIntent = z.infer<
  typeof currencyRestrictionIntentSchema
>;
export type RoundUpIntent = z.infer<typeof roundUpIntentSchema>;
export type GatedProviderIntentDocument =
  | MarketerAssignmentIntent
  | CurrencyRestrictionIntent
  | RoundUpIntent;

export function parseGatedProviderIntent(
  kind: GatedProviderIntentKind,
  value: unknown
): GatedProviderIntentDocument {
  const schema = {
    marketer_assignment: marketerAssignmentIntentSchema,
    currency_restrictions: currencyRestrictionIntentSchema,
    round_up: roundUpIntentSchema,
  }[kind];
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new ProviderCommandInvariantError(
      'Gated provider desired state is invalid',
      'gated_provider_intent_invalid'
    );
  }
  return parsed.data;
}
