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
    display_title: z.string().nullable(),
    display_subtitle: z.string().nullable().optional(),
    display_description: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
    category: z.string().nullable().optional(),
    type: z.string().nullable().optional(),
    subtype: z.string().nullable().optional(),
    sort_order: z.number().int().nullable().optional(),
    unrestricted: z.boolean().optional(),
    display_icon_url: z.string().url().nullable().optional(),
    secondary_display_icon_url: z.string().url().nullable().optional(),
    display_icon_bg_color: z.string().nullable().optional(),
    display_icon_to_use: z.string().nullable().optional(),
    feature_campaign_image_url: z.string().url().nullable().optional(),
    display_activation_toggle_title: z.string().nullable().optional(),
    distribution_mode: z.string().nullable().optional(),
    marketer_assignment_mode: z.string().nullable().optional(),
    info_page_url: z.string().url().nullable().optional(),
    external_api_url: z.string().url().nullable().optional(),
    redirect_url: z.string().url().nullable().optional(),
    offer_type: z.string().nullable().optional(),
    url: z.string().url().nullable().optional(),
    webkit_url: z.string().url().nullable().optional(),
    include_fm_token: z.union([z.string(), z.boolean()]).nullable().optional(),
    sso_aud: z.string().nullable().optional(),
    free_money_enabled: z.boolean().nullable().optional(),
    banner_images: z
      .array(
        z
          .object({
            uuid: z.string().uuid(),
            url: z.string().url(),
          })
          .passthrough()
      )
      .optional(),
    marketer_uuid: z.string().uuid().nullable().optional(),
    created_at: z.string().datetime({ offset: true }).nullable().optional(),
    updated_at: z.string().datetime({ offset: true }).nullable().optional(),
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
