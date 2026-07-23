import { z } from 'zod';
import { cardsPaginationSchema } from './cards-payment-dtos';

export const adminReferenceSchema = z
  .object({
    uuid: z.string().uuid(),
    name: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
    business_uuid: z.string().uuid().nullable().optional(),
    distributor_uuid: z.string().uuid().nullable().optional(),
  })
  .passthrough();

export const adminFeatureSchema = z
  .object({
    feature_uuid: z.string().uuid(),
    display_title: z.string(),
    status: z.string().nullable().optional(),
    category: z.string().nullable().optional(),
    type: z.string().nullable().optional(),
    distribution_mode: z.string().nullable().optional(),
    marketer_assignment_mode: z.string().nullable().optional(),
    marketer_uuid: z.string().uuid().nullable().optional(),
  })
  .passthrough();

export const syndicationSchema = z
  .object({
    syndication_uuid: z.string().uuid(),
    feature_uuid: z.string().uuid(),
    business_uuid: z.string().uuid(),
    business_name: z.string().nullable().optional(),
    assignment_mode: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
  })
  .passthrough();

export const marketerReferenceSchema = z
  .object({
    marketer_uuid: z.string().uuid(),
    name: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
  })
  .passthrough();

export const marketerDistributorSchema = z
  .object({
    distributor_uuid: z.string().uuid(),
    name: z.string().nullable().optional(),
    marketer_uuid: z.string().uuid(),
    status: z.string().nullable().optional(),
  })
  .passthrough();

export const marketerCardSchema = z
  .object({
    distributor_card_uuid: z.string().uuid(),
    name: z.string().nullable().optional(),
    distributor_uuid: z.string().uuid(),
    status: z.string().nullable().optional(),
  })
  .passthrough();

export const assignmentSchema = z
  .object({
    assignment_uuid: z.string().uuid(),
    syndication_uuid: z.string().uuid(),
    distributor_uuid: z.string().uuid(),
    distributor_name: z.string().nullable().optional(),
    card_assignment_mode: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
  })
  .passthrough();

export const assignmentCardSchema = z
  .object({
    distributor_card_uuid: z.string().uuid(),
    distributor_card_name: z.string().nullable().optional(),
    sort_order: z.number().int().nullable().optional(),
    status: z.string().nullable().optional(),
  })
  .passthrough();

export const assignmentSummarySchema = z
  .object({
    assignment_uuid: z.string().uuid(),
    distributor_uuid: z.string().uuid(),
    distributor_name: z.string().nullable().optional(),
    card_assignment_mode: z.string().nullable().optional(),
    total_cards: z.number().int().min(0).optional(),
    bundled_cards: z.number().int().min(0).optional(),
  })
  .passthrough();

/** Deliberately strips provider-returned auth usernames and secret fields. */
export const safeWebhookSchema = z.object({
  webhook_uuid: z.string().uuid(),
  webhook_url: z.string().url(),
  status: z.string().nullable().optional(),
  webhook_name: z.string().nullable().optional(),
  originator_identifier: z.string().nullable().optional(),
  webhook_event_type: z.string(),
});

export const webhookListSchema = z.object({
  webhooks: z.array(safeWebhookSchema),
  pagination: cardsPaginationSchema,
});

export const supportedWebhookEventsSchema = z.object({
  supported_event_types: z.array(z.string()),
});
