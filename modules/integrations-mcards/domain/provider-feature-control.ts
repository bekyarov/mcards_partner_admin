import { z } from 'zod';
import { ProviderCommandInvariantError } from './provider-command';

const safeText = (maximum: number) => z.string().trim().min(1).max(maximum);
const optionalText = (maximum: number) => z.string().trim().max(maximum);
const opaqueProviderValue = z.string().trim().min(1).max(100);
const secureUrl = z
  .url()
  .max(2_048)
  .refine((value) => new URL(value).protocol === 'https:', {
    message: 'Provider feature URLs must use HTTPS',
  });

/**
 * Only fields with unambiguous scalar semantics are publishable. Provider
 * categorical fields without documented vocabularies deliberately remain out
 * of this patch schema.
 */
export const adminFeaturePatchSchema = z
  .object({
    display_title: safeText(160).optional(),
    display_subtitle: optionalText(240).optional(),
    display_description: optionalText(4_000).optional(),
    sort_order: z.number().int().min(0).max(100_000).optional(),
    unrestricted: z.boolean().optional(),
    display_icon_bg_color: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/)
      .optional(),
    display_activation_toggle_title: optionalText(240).optional(),
    info_page_url: secureUrl.optional(),
    external_api_url: secureUrl.optional(),
    redirect_url: secureUrl.optional(),
    url: secureUrl.optional(),
    webkit_url: secureUrl.optional(),
    include_fm_token: z.boolean().optional(),
    sso_aud: optionalText(240).optional(),
    free_money_enabled: z.boolean().optional(),
  })
  .strict();

export const adminFeatureCreateSchema = adminFeaturePatchSchema.extend({
  marketer_uuid: z.uuid(),
  type: opaqueProviderValue,
  subtype: opaqueProviderValue,
  offer_type: opaqueProviderValue,
  display_title: safeText(160),
  status: opaqueProviderValue,
  category: opaqueProviderValue,
});

const distributionIntentSchema = z
  .object({
    distributionMode: safeText(100),
    marketerAssignmentMode: safeText(100),
  })
  .strict();

const syndicationIntentSchema = z
  .discriminatedUnion('action', [
    z
      .object({
        syndicationId: z.uuid(),
        action: z.literal('update'),
        status: safeText(100).optional(),
        assignmentMode: safeText(100).optional(),
      })
      .strict()
      .refine((value) => value.status || value.assignmentMode, {
        message: 'A syndication update must change at least one field',
      }),
    z
      .object({
        syndicationId: z.uuid(),
        action: z.literal('remove'),
      })
      .strict(),
  ]);

export const providerFeatureControlDocumentSchema = z
  .object({
    patch: adminFeaturePatchSchema.default({}),
    assets: z
      .object({
        displayIconAssetId: z.uuid().optional(),
        secondaryDisplayIconAssetId: z.uuid().optional(),
        featureCampaignImageAssetId: z.uuid().optional(),
        bannerImageAssetIds: z
          .array(z.uuid())
          .max(20)
          .refine((values) => new Set(values).size === values.length, {
            message: 'Banner asset identities cannot repeat',
          })
          .default([]),
        bannerImageRemovalIds: z
          .array(z.uuid())
          .max(20)
          .refine((values) => new Set(values).size === values.length, {
            message: 'Banner removal identities cannot repeat',
          })
          .default([]),
      })
      .strict()
      .default({ bannerImageAssetIds: [], bannerImageRemovalIds: [] }),
    /**
     * D11 allows local intent but blocks dispatch until mCards confirms these
     * opaque vocabularies and selected-card behaviour.
     */
    distributionIntent: distributionIntentSchema.optional(),
    syndicationIntents: z
      .array(syndicationIntentSchema)
      .max(100)
      .refine(
        (values) =>
          new Set(values.map(({ syndicationId }) => syndicationId)).size
          === values.length,
        { message: 'A syndication may appear only once' }
      )
      .default([]),
  })
  .strict()
  .refine(
    (value) =>
      Object.keys(value.patch).length > 0
      || Boolean(value.assets.displayIconAssetId)
      || Boolean(value.assets.secondaryDisplayIconAssetId)
      || Boolean(value.assets.featureCampaignImageAssetId)
      || value.assets.bannerImageAssetIds.length > 0
      || value.assets.bannerImageRemovalIds.length > 0
      || Boolean(value.distributionIntent)
      || value.syndicationIntents.length > 0,
    { message: 'Feature control intent cannot be empty' }
  );

export type AdminFeaturePatch = z.infer<typeof adminFeaturePatchSchema>;
export type AdminFeatureCreate = z.infer<typeof adminFeatureCreateSchema>;
export type ProviderFeatureControlDocument = z.infer<
  typeof providerFeatureControlDocumentSchema
>;
export type ProviderFeatureSyndicationIntent =
  ProviderFeatureControlDocument['syndicationIntents'][number];

export function parseProviderFeatureControlDocument(
  value: unknown
): ProviderFeatureControlDocument {
  const parsed = providerFeatureControlDocumentSchema.safeParse(value);
  if (!parsed.success) {
    throw new ProviderCommandInvariantError(
      'Provider feature desired state is invalid',
      'provider_feature_document_invalid'
    );
  }
  return parsed.data;
}
