import { z } from 'zod';

/**
 * mCards UAT contains legacy identifiers that use the canonical UUID text
 * shape but predate RFC variant/version bit enforcement. PostgreSQL's uuid
 * type accepts these values, so provider IDs validate their shape here while
 * local application IDs continue to use z.uuid().
 */
export const providerUuidSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    'Invalid provider UUID'
  );

export const providerPaginationSchema = z.object({
  page: z.number().int().min(1),
  per_page: z.number().int().min(1).max(100),
  count: z.number().int().min(0).optional(),
  total_count: z.number().int().min(0),
});

export const providerMarketerSummarySchema = z.object({
  marketer_uuid: providerUuidSchema,
  name: z.string().nullable(),
});

export const providerDistributorSchema = z
  .object({
    distributor_uuid: providerUuidSchema,
    distributor_name: z.string(),
    marketer: providerMarketerSummarySchema.nullable().optional(),
    distributor_operations_account: z.record(z.string(), z.unknown()),
  })
  .passthrough();

export const providerDistributorCardSummarySchema = z
  .object({
    distributor_card_uuid: providerUuidSchema,
    distributor_card_title: z.string(),
    distributor_card_image_url: z.string().url().nullable().optional(),
    distributor: z
      .object({
        distributor_uuid: providerUuidSchema,
        distributor_name: z.string(),
        marketer: providerMarketerSummarySchema.nullable().optional(),
      })
      .optional(),
  })
  .passthrough();

export const providerCardholderCardSchema = z
  .object({
    cardholder_card_uuid: providerUuidSchema,
    last_four: z.string().max(4).nullable().optional(),
    status: z.string(),
    activated_at: z.string().datetime({ offset: true }).nullable().optional(),
    distributor_card: providerDistributorCardSummarySchema,
  })
  .passthrough();

export const providerCardholderSchema = z
  .object({
    cardholder_uuid: providerUuidSchema,
    first_name: z.string().nullable(),
    last_name: z.string().nullable(),
    email: z.string().nullable().optional(),
    phone: z.string().nullable().optional(),
    joined_at: z.string().datetime({ offset: true }).nullable().optional(),
    status: z.string().nullable().optional(),
    cardholder_cards: z.array(providerCardholderCardSchema),
    stats: z.record(z.string(), z.unknown()).nullable().optional(),
  })
  .passthrough();

export const providerCardholderListSchema = z.object({
  cardholders: z.array(providerCardholderSchema),
  pagination: providerPaginationSchema,
});

export const providerDistributorCardSchema =
  providerDistributorCardSummarySchema.extend({
    status: z.string().optional(),
    styling: z.record(z.string(), z.unknown()).nullable().optional(),
    feature_bundle: z.record(z.string(), z.unknown()).nullable().optional(),
    available_features: z
      .array(z.record(z.string(), z.unknown()))
      .optional(),
  });

export const providerDistributorCardListSchema = z.object({
  distributor_cards: z.array(providerDistributorCardSchema),
  pagination: providerPaginationSchema,
});

export const providerDashboardFactSchema = z.record(z.string(), z.unknown());

export const providerSourceFactSchema = z.record(z.string(), z.unknown());
export const providerSourceFactListSchema = z.array(providerSourceFactSchema);
export const providerFlexiblePaginationSchema = z
  .object({
    page: z.number().int().min(1).optional(),
    per_page: z.number().int().min(1).max(100).optional(),
    count: z.number().int().min(0).optional(),
    total_count: z.number().int().min(0).optional(),
  })
  .passthrough();
export const providerFeatureReferenceSchema = z
  .object({
    feature_uuid: providerUuidSchema,
    display_title: z.string(),
    display_subtitle: z.string().nullable().optional(),
    display_description: z.string().nullable().optional(),
    category: z.string().nullable().optional(),
    unrestricted: z.boolean(),
  })
  .passthrough();

export type ProviderCardholder = z.infer<typeof providerCardholderSchema>;
export type ProviderDistributor = z.infer<typeof providerDistributorSchema>;
export type ProviderDistributorCard = z.infer<
  typeof providerDistributorCardSchema
>;

export type CardholderProjection = {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  status: string;
  joinedAt: string | null;
  cards: {
    id: string;
    programId: string;
    programTitle: string;
    lastFour: string | null;
    status: string;
  }[];
};

function maskEmail(value: string | null | undefined) {
  if (!value) return null;
  const [name, domain] = value.split('@');
  return `${name.slice(0, 1)}***@${domain}`;
}

function normalizedEmail(value: string | null | undefined) {
  if (!value) return null;
  return z.string().email().safeParse(value).success ? value : null;
}

function maskPhone(value: string | null | undefined) {
  if (!value) return null;
  return `${'*'.repeat(Math.max(0, value.length - 4))}${value.slice(-4)}`;
}

export function projectCardholder(
  value: ProviderCardholder,
  pii: 'full' | 'masked'
): CardholderProjection {
  const email = normalizedEmail(value.email);
  const phone = value.phone ?? null;
  return {
    id: value.cardholder_uuid.toLowerCase(),
    displayName:
      [value.first_name, value.last_name].filter(Boolean).join(' ') ||
      'Unnamed cardholder',
    email: pii === 'full' ? email : maskEmail(email),
    phone: pii === 'full' ? phone : maskPhone(phone),
    status: value.status ?? 'unknown',
    joinedAt: value.joined_at
      ? new Date(value.joined_at).toISOString()
      : null,
    cards: value.cardholder_cards.map((card) => ({
      id: card.cardholder_card_uuid.toLowerCase(),
      programId: card.distributor_card.distributor_card_uuid.toLowerCase(),
      programTitle: card.distributor_card.distributor_card_title,
      lastFour: card.last_four ?? null,
      status: card.status,
    })),
  };
}

export function assertCardholderBelongsToMappedPrograms(
  cardholder: ProviderCardholder,
  mappedProgramIds: readonly string[]
) {
  const allowed = new Set(mappedProgramIds.map((id) => id.toLowerCase()));
  if (
    cardholder.cardholder_cards.length === 0 ||
    cardholder.cardholder_cards.some(
      (card) =>
        !allowed.has(card.distributor_card.distributor_card_uuid.toLowerCase())
    )
  ) {
    throw new Error('provider_child_mapping_mismatch');
  }
}
