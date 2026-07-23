import { z } from 'zod';
import {
  adminFeatureSchema,
  adminReferenceSchema,
  assignmentCardSchema,
  assignmentSchema,
  assignmentSummarySchema,
  marketerCardSchema,
  marketerReferenceSchema,
  safeWebhookSchema,
  syndicationSchema,
  webhookListSchema,
} from '../../domain/distribution-dtos';
import { cardsPaginationSchema } from '../../domain/cards-payment-dtos';
import { baselineProviderOperations } from './baseline-operations';
import { registerProviderOperation } from './operation-registry';

const environments = ['uat', 'production'] as const;
const operation = <T>(
  family: 'admin' | 'marketer' | 'webhooks',
  input: {
    key: string;
    pathTemplate: string;
    responseSchema: z.ZodType<T>;
  }
) =>
  registerProviderOperation({
    ...input,
    family,
    method: 'GET',
    capability: `${family}.read`,
    environments,
  });
const page = <K extends string, T extends z.ZodTypeAny>(key: K, item: T) =>
  z.object({
    [key]: z.array(item),
    pagination: cardsPaginationSchema,
  }) as unknown as z.ZodType<
    { pagination: z.infer<typeof cardsPaginationSchema> } & Record<
      K,
      z.infer<T>[]
    >
  >;

export const distributionOperations = {
  adminDistributors: baselineProviderOperations.adminDistributors,
  adminCards: operation('admin', {
    key: 'admin.get.api.admin.api.v1.distributor.cards',
    pathTemplate: '/api/admin_api/v1/distributor_cards',
    responseSchema: page('distributor_cards', adminReferenceSchema),
  }),
  adminMarketers: operation('admin', {
    key: 'admin.get.api.admin.api.v1.marketers',
    pathTemplate: '/api/admin_api/v1/marketers',
    responseSchema: page('marketers', adminReferenceSchema),
  }),
  adminFeatures: operation('admin', {
    key: 'admin.get.api.admin.api.v1.features',
    pathTemplate: '/api/admin_api/v1/features',
    responseSchema: page('features', adminFeatureSchema),
  }),
  adminFeature: operation('admin', {
    key: 'admin.get.api.admin.api.v1.features.feature.uuid',
    pathTemplate: '/api/admin_api/v1/features/{feature_uuid}',
    responseSchema: adminFeatureSchema,
  }),
  adminBannerImages: operation('admin', {
    key: 'admin.get.api.admin.api.v1.features.feature.uuid.banner.images',
    pathTemplate: '/api/admin_api/v1/features/{feature_uuid}/banner_images',
    responseSchema: z.object({
      banner_images: z.array(
        z.object({
          uuid: z.string().uuid(),
          url: z.string().url(),
          created_at: z.string().datetime({ offset: true }).optional(),
        })
      ),
    }),
  }),
  adminSyndications: operation('admin', {
    key: 'admin.get.api.admin.api.v1.features.feature.uuid.syndications',
    pathTemplate: '/api/admin_api/v1/features/{feature_uuid}/syndications',
    responseSchema: z.object({ syndications: z.array(syndicationSchema) }),
  }),
  marketerDistributors: baselineProviderOperations.marketerDistributors,
  marketerCards: operation('marketer', {
    key: 'marketer.get.api.marketer.api.v1.distributor.cards',
    pathTemplate: '/api/marketer_api/v1/distributor_cards',
    responseSchema: page('distributor_cards', marketerCardSchema),
  }),
  marketers: operation('marketer', {
    key: 'marketer.get.api.marketer.api.v1.marketers',
    pathTemplate: '/api/marketer_api/v1/marketers',
    responseSchema: page('marketers', marketerReferenceSchema),
  }),
  marketerFeatures: operation('marketer', {
    key: 'marketer.get.api.marketer.api.v1.features',
    pathTemplate: '/api/marketer_api/v1/features',
    responseSchema: page('features', adminFeatureSchema),
  }),
  marketerFeature: operation('marketer', {
    key: 'marketer.get.api.marketer.api.v1.features.feature.uuid',
    pathTemplate: '/api/marketer_api/v1/features/{feature_uuid}',
    responseSchema: adminFeatureSchema,
  }),
  marketerSyndications: operation('marketer', {
    key: 'marketer.get.api.marketer.api.v1.features.feature.uuid.syndications',
    pathTemplate:
      '/api/marketer_api/v1/features/{feature_uuid}/syndications',
    responseSchema: page('syndications', syndicationSchema),
  }),
  marketerAssignments: operation('marketer', {
    key: 'marketer.get.api.marketer.api.v1.features.feature.uuid.syndications.syndication.uuid.assignments',
    pathTemplate:
      '/api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/assignments',
    responseSchema: page('assignments', assignmentSchema),
  }),
  assignmentCards: operation('marketer', {
    key: 'marketer.get.api.marketer.api.v1.features.feature.uuid.syndications.syndication.uuid.assignments.assignment.uuid.cards',
    pathTemplate:
      '/api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/assignments/{assignment_uuid}/cards',
    responseSchema: z.object({ cards: z.array(assignmentCardSchema) }),
  }),
  assignmentSummary: operation('marketer', {
    key: 'marketer.get.api.marketer.api.v1.features.feature.uuid.syndications.syndication.uuid.assignments.assignment.uuid.summary',
    pathTemplate:
      '/api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/assignments/{assignment_uuid}/summary',
    responseSchema: assignmentSummarySchema,
  }),
  supportedWebhookEvents:
    baselineProviderOperations.supportedWebhookEvents,
  webhooks: operation('webhooks', {
    key: 'webhooks.get.api.webhook.webhooks',
    pathTemplate: '/api/webhook/webhooks',
    responseSchema: webhookListSchema,
  }),
  webhook: operation('webhooks', {
    key: 'webhooks.get.api.webhook.webhooks.webhook.uuid',
    pathTemplate: '/api/webhook/webhooks/{webhook_uuid}',
    responseSchema: z.object({ webhook: safeWebhookSchema }),
  }),
} as const;
