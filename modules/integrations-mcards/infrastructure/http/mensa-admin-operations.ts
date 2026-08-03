import { z } from 'zod';
import {
  adminFeatureCreateSchema,
  adminFeaturePatchSchema,
} from '../../domain/provider-feature-control';
import {
  adminFeatureSchema,
  syndicationSchema,
} from '../../domain/distribution-dtos';
import { registerProviderWriteOperation } from './operation-registry';

const environments = ['uat', 'production'] as const;
const fileRequest = z.object({ file: z.instanceof(Blob) }).strict();
const imageUploadResponse = z.object({ url: z.url() }).strict();
const bannerImageSchema = z
  .object({
    uuid: z.uuid(),
    url: z.url(),
    created_at: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .passthrough();
const opaqueProviderValue = z.string().trim().min(1).max(100);

export const mensaAdminOperations = {
  createFeature: registerProviderWriteOperation({
    key: 'admin.post.api.admin.api.v1.features',
    family: 'admin',
    method: 'POST',
    pathTemplate: '/api/admin_api/v1/features',
    capability: 'admin.features.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [201],
    requestSchema: adminFeatureCreateSchema,
    responseSchema: z.object({ feature: adminFeatureSchema }).strict(),
  }),
  patchFeature: registerProviderWriteOperation({
    key: 'admin.patch.api.admin.api.v1.features.feature.uuid',
    family: 'admin',
    method: 'PATCH',
    pathTemplate: '/api/admin_api/v1/features/{feature_uuid}',
    capability: 'admin.features.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [200],
    requestSchema: adminFeaturePatchSchema.refine(
      (value) => Object.keys(value).length > 0,
      'At least one feature field is required'
    ),
    responseSchema: z.object({ feature: adminFeatureSchema }).strict(),
  }),
  uploadDisplayIcon: registerProviderWriteOperation({
    key: 'admin.post.api.admin.api.v1.features.feature.uuid.display.icon',
    family: 'admin',
    method: 'POST',
    pathTemplate: '/api/admin_api/v1/features/{feature_uuid}/display_icon',
    capability: 'admin.features.write',
    environments,
    requestEncoding: 'multipart',
    successStatuses: [200],
    requestSchema: fileRequest,
    responseSchema: imageUploadResponse,
  }),
  uploadSecondaryDisplayIcon: registerProviderWriteOperation({
    key: 'admin.post.api.admin.api.v1.features.feature.uuid.secondary.display.icon',
    family: 'admin',
    method: 'POST',
    pathTemplate:
      '/api/admin_api/v1/features/{feature_uuid}/secondary_display_icon',
    capability: 'admin.features.write',
    environments,
    requestEncoding: 'multipart',
    successStatuses: [200],
    requestSchema: fileRequest,
    responseSchema: imageUploadResponse,
  }),
  uploadFeatureCampaignImage: registerProviderWriteOperation({
    key: 'admin.post.api.admin.api.v1.features.feature.uuid.feature.campaign.image',
    family: 'admin',
    method: 'POST',
    pathTemplate:
      '/api/admin_api/v1/features/{feature_uuid}/feature_campaign_image',
    capability: 'admin.features.write',
    environments,
    requestEncoding: 'multipart',
    successStatuses: [200],
    requestSchema: fileRequest,
    responseSchema: imageUploadResponse,
  }),
  createBannerImage: registerProviderWriteOperation({
    key: 'admin.post.api.admin.api.v1.features.feature.uuid.banner.images',
    family: 'admin',
    method: 'POST',
    pathTemplate: '/api/admin_api/v1/features/{feature_uuid}/banner_images',
    capability: 'admin.features.write',
    environments,
    requestEncoding: 'multipart',
    successStatuses: [201],
    requestSchema: fileRequest,
    responseSchema: z.object({ banner_image: bannerImageSchema }).strict(),
  }),
  removeBannerImage: registerProviderWriteOperation({
    key: 'admin.delete.api.admin.api.v1.features.feature.uuid.banner.images.banner.image.uuid',
    family: 'admin',
    method: 'DELETE',
    pathTemplate:
      '/api/admin_api/v1/features/{feature_uuid}/banner_images/{banner_image_uuid}',
    capability: 'admin.features.write',
    environments,
    requestEncoding: 'none',
    successStatuses: [204],
    requestSchema: z.object({}).strict(),
    responseSchema: z.null(),
  }),
  updateDistribution: registerProviderWriteOperation({
    key: 'admin.put.api.admin.api.v1.features.feature.uuid.distribution',
    family: 'admin',
    method: 'PUT',
    pathTemplate: '/api/admin_api/v1/features/{feature_uuid}/distribution',
    capability: 'admin.features.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [200],
    requestSchema: z
      .object({
        distribution_mode: z.string().trim().min(1).max(100),
        marketer_assignment_mode: z.string().trim().min(1).max(100),
      })
      .strict(),
    responseSchema: z
      .object({
        feature_uuid: z.uuid(),
        distribution_mode: z.string(),
        marketer_assignment_mode: z.string().nullable(),
      })
      .passthrough(),
  }),
  updateSyndication: registerProviderWriteOperation({
    key: 'admin.patch.api.admin.api.v1.features.feature.uuid.syndications.syndication.uuid',
    family: 'admin',
    method: 'PATCH',
    pathTemplate:
      '/api/admin_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}',
    capability: 'admin.features.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [200],
    requestSchema: z
      .object({
        assignment_mode: z.string().trim().min(1).max(100).optional(),
        status: z.string().trim().min(1).max(100).optional(),
      })
      .strict()
      .refine((value) => value.assignment_mode || value.status, {
        message: 'At least one syndication field is required',
      }),
    responseSchema: z.object({ syndication: syndicationSchema }).strict(),
  }),
  createSyndication: registerProviderWriteOperation({
    key: 'admin.post.api.admin.api.v1.features.feature.uuid.syndications',
    family: 'admin',
    method: 'POST',
    pathTemplate: '/api/admin_api/v1/features/{feature_uuid}/syndications',
    capability: 'admin.features.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [201],
    requestSchema: z
      .object({
        business_uuid: z.uuid(),
        assignment_mode: opaqueProviderValue.optional(),
      })
      .strict(),
    responseSchema: z.object({ syndication: syndicationSchema }).strict(),
  }),
  removeSyndication: registerProviderWriteOperation({
    key: 'admin.delete.api.admin.api.v1.features.feature.uuid.syndications.syndication.uuid',
    family: 'admin',
    method: 'DELETE',
    pathTemplate:
      '/api/admin_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}',
    capability: 'admin.features.write',
    environments,
    requestEncoding: 'none',
    successStatuses: [204],
    requestSchema: z.object({}).strict(),
    responseSchema: z.null(),
  }),
} as const;
