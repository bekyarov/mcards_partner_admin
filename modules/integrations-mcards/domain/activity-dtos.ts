import { z } from 'zod';
import { providerPaginationSchema, providerUuidSchema } from './lyra-dtos';

export const activityTransactionSchema = z
  .object({
    transaction_uuid: providerUuidSchema,
    amount: z.number().finite(),
    currency: z.string().nullable().optional(),
    occurred_at: z.string().datetime({ offset: true }),
    status: z.string().nullable().optional(),
    cardholder_card: z.record(z.string(), z.unknown()).nullable().optional(),
    location: z.record(z.string(), z.unknown()).nullable().optional(),
    round_up_events: z
      .array(z.record(z.string(), z.unknown()))
      .optional(),
  })
  .passthrough();

export const activityLocationSchema = z
  .object({
    location_uuid: z.string().uuid(),
    name: z.string().nullable(),
    full_address: z.string().nullable().optional(),
    latitude: z.number().finite().nullable().optional(),
    longitude: z.number().finite().nullable().optional(),
    phone: z.string().nullable().optional(),
    website: z.string().url().nullable().optional(),
    created_at: z.string().datetime({ offset: true }).optional(),
    updated_at: z.string().datetime({ offset: true }).optional(),
  })
  .passthrough();

export const activityTerminalSchema = z
  .object({
    terminal_uuid: z.string().uuid(),
    terminal_id: z.string().nullable().optional(),
    acquirer_id: z.string().nullable().optional(),
    merchant_id: z.string().nullable().optional(),
    user_friendly_name: z.string().nullable().optional(),
    location_uuid: z.string().uuid().nullable().optional(),
    created_at: z.string().datetime({ offset: true }),
    updated_at: z.string().datetime({ offset: true }),
  })
  .passthrough();

export const campaignSchema = z
  .object({
    card_campaign_uuid: z.string().uuid(),
    name: z.string(),
    status: z.string(),
    item_count: z.number().int().min(0),
    delivered_count: z.number().int().min(0),
    activated_count: z.number().int().min(0),
    total_mcash_amount: z.number().finite(),
    total_mcards_points: z.number().finite(),
    location_restriction_count: z.number().int().min(0),
    created_at: z.string().datetime({ offset: true }).optional(),
    updated_at: z.string().datetime({ offset: true }).optional(),
  })
  .passthrough();

export const roundUpConfigurationSchema = z
  .object({
    uuid: z.string().uuid(),
    cardholder_card_uuid: z.string().uuid(),
    distributor_card_uuid: z.string().uuid(),
    status: z.string(),
    mode: z.string(),
    custom_increment_cents: z.number().int().nullable().optional(),
    collection_cap_cents: z.number().int().nullable().optional(),
    collected_to_date_cents: z.number().int(),
    destination_account_uuid: z.string().uuid(),
  })
  .passthrough();

export const roundUpSettingSchema = z
  .object({
    distributor_card_uuid: z.string().uuid(),
    status: z.string(),
    fee_percentage: z.number().finite(),
    revenue_account_uuid: z.string().uuid().nullable().optional(),
  })
  .passthrough();

export const roundUpEventSchema = z
  .object({
    uuid: z.string().uuid(),
    card_transaction_uuid: z.string().uuid(),
    round_up_configuration_uuid: z.string().uuid(),
    original_amount_cents: z.number().int().nullable().optional(),
    rounded_amount_cents: z.number().int().nullable().optional(),
    round_up_amount_cents: z.number().int().nullable().optional(),
    fee_cents: z.number().int().nullable().optional(),
    net_destination_cents: z.number().int().nullable().optional(),
    status: z.string(),
  })
  .passthrough();

export const currencySchema = z
  .object({
    currency_uuid: z.string().uuid(),
    currency_name: z.string(),
    currency_status: z.string(),
    currency_type: z.string(),
    currency_icon: z.string().url().nullable().optional(),
    balance_operating_mode: z.string().nullable().optional(),
  })
  .passthrough();

export const currencyProviderSchema = z
  .object({
    currency_provider_uuid: z.string().uuid(),
    currency_provider_name: z.string(),
    currency_provider_operations_account: z.record(z.string(), z.unknown()),
  })
  .passthrough();

export const currencyBalanceSchema = z
  .object({
    currency_uuid: z.string().uuid(),
    available_balance: z.number().finite(),
    current_balance: z.number().finite().optional(),
  })
  .passthrough();

export const currencyTransactionSchema = z
  .object({
    cardholder_card_transaction_uuid: z.string().uuid(),
    total_amount: z.number().finite(),
    created_at: z.string().datetime({ offset: true }),
    updated_at: z.string().datetime({ offset: true }),
    transaction_title: z.string().nullable().optional(),
  })
  .passthrough();

export const currencyRestrictionSchema = z
  .object({
    location_restriction_uuid: z.string().uuid(),
    restriction_type: z.string(),
    match_filter: z.string(),
    value: z.string(),
    created_at: z.string().datetime({ offset: true }),
    updated_at: z.string().datetime({ offset: true }),
  })
  .passthrough();

export const activityPage = <K extends string, T extends z.ZodTypeAny>(
  key: K,
  item: T
) =>
  z.object({
    [key]: z.array(item),
    pagination: providerPaginationSchema,
  }) as unknown as z.ZodType<
    { pagination: z.infer<typeof providerPaginationSchema> } & Record<
      K,
      z.infer<T>[]
    >
  >;

export const safeOpaqueRecordSchema = z.record(z.string(), z.unknown());
