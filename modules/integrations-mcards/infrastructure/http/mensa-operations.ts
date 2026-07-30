import { z } from 'zod';
import { registerProviderWriteOperation } from './operation-registry';

const environments = ['uat', 'production'] as const;
const color = z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable();

export const providerCardStylingSchema = z.object({
  mcash_title: z.string().max(64).nullable().optional(),
  mcash_icon_url: z.url().nullable().optional(),
  gradient_start: color.optional(),
  gradient_middle: color.optional(),
  gradient_end: color.optional(),
  splash_screen_image_url: z.url().nullable().optional(),
}).strict();

const cardStylingPatchSchema = z.object({
  mcash_title: z.string().max(64).nullable().optional(),
  gradient_start: color.optional(),
  gradient_middle: color.optional(),
  gradient_end: color.optional(),
}).strict().refine(
  (value) => Object.keys(value).length > 0,
  'At least one styling field is required'
);

const featureIdentitySchema = z.object({
  feature_uuid: z.uuid(),
}).passthrough();

const bundledFeatureSchema = z.object({
  bundled_feature_uuid: z.uuid(),
  bundled: z.boolean().optional(),
  sort_order: z.number().int().min(0).optional(),
}).passthrough();

export const mensaDistributorOperations = {
  patchStyling: registerProviderWriteOperation({
    key: 'distributors.patch.api.distributors.v1.distributor.cards.distributor.card.uuid.styling',
    family: 'distributors',
    method: 'PATCH',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/styling',
    capability: 'distributors.styling.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [200],
    requestSchema: cardStylingPatchSchema,
    responseSchema: z.object({ styling: providerCardStylingSchema }).strict(),
  }),
  uploadMCashIcon: registerProviderWriteOperation({
    key: 'distributors.post.api.distributors.v1.distributor.cards.distributor.card.uuid.styling.mcash.icon',
    family: 'distributors',
    method: 'POST',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/styling/mcash_icon',
    capability: 'distributors.styling.write',
    environments,
    requestEncoding: 'multipart',
    successStatuses: [200],
    requestSchema: z.object({ file: z.instanceof(Blob) }).strict(),
    responseSchema: z.object({ mcash_icon_url: z.url() }).strict(),
  }),
  uploadSplashScreen: registerProviderWriteOperation({
    key: 'distributors.post.api.distributors.v1.distributor.cards.distributor.card.uuid.styling.splash.screen.image',
    family: 'distributors',
    method: 'POST',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/styling/splash_screen_image',
    capability: 'distributors.styling.write',
    environments,
    requestEncoding: 'multipart',
    successStatuses: [200],
    requestSchema: z.object({ file: z.instanceof(Blob) }).strict(),
    responseSchema: z.object({ splash_screen_image_url: z.url() }).strict(),
  }),
  addFeatures: registerProviderWriteOperation({
    key: 'distributors.post.api.distributors.v1.distributor.cards.distributor.card.uuid.features',
    family: 'distributors',
    method: 'POST',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/features',
    capability: 'distributors.features.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [200],
    requestSchema: z.object({
      feature_uuids: z.array(z.uuid()).min(1).max(100),
      bundled: z.boolean(),
    }).strict(),
    responseSchema: z.object({
      results: z.array(z.object({
        feature: featureIdentitySchema,
        bundled_feature: bundledFeatureSchema.nullable(),
      }).strict()),
    }).strict(),
  }),
  updateFeature: registerProviderWriteOperation({
    key: 'distributors.patch.api.distributors.v1.distributor.cards.distributor.card.uuid.features.bundled.feature.uuid',
    family: 'distributors',
    method: 'PATCH',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/features/{bundled_feature_uuid}',
    capability: 'distributors.features.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [200],
    requestSchema: z.object({ bundled: z.boolean() }).strict(),
    responseSchema: bundledFeatureSchema,
  }),
  removeFeature: registerProviderWriteOperation({
    key: 'distributors.delete.api.distributors.v1.distributor.cards.distributor.card.uuid.features.bundled.feature.uuid',
    family: 'distributors',
    method: 'DELETE',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/features/{bundled_feature_uuid}',
    capability: 'distributors.features.write',
    environments,
    requestEncoding: 'none',
    successStatuses: [204],
    requestSchema: z.object({}).strict(),
    responseSchema: z.null(),
  }),
  reorderFeatures: registerProviderWriteOperation({
    key: 'distributors.patch.api.distributors.v1.distributor.cards.distributor.card.uuid.features.order',
    family: 'distributors',
    method: 'PATCH',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/features/order',
    capability: 'distributors.features.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [200],
    requestSchema: z.object({
      bundled_feature_uuids: z.array(z.uuid()).max(100).refine(
        (values) => new Set(values).size === values.length,
        'Feature order cannot contain duplicates'
      ),
    }).strict(),
    responseSchema: z.record(z.string(), z.unknown()),
  }),
} as const;
