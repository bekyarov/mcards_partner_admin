import { z } from 'zod';

export const verticalCatalogStatuses = ['active', 'retired'] as const;
export type VerticalCatalogStatus = (typeof verticalCatalogStatuses)[number];

export const verticalVersionStatuses = [
  'draft',
  'published',
  'superseded',
] as const;
export type VerticalVersionStatus = (typeof verticalVersionStatuses)[number];

export const verticalIconKeys = [
  'building',
  'church',
  'graduation_cap',
  'heart_handshake',
  'hotel',
  'star',
  'store',
  'trophy',
  'users',
] as const;
export type VerticalIconKey = (typeof verticalIconKeys)[number];

export const distributorNavigationKeys = [
  'overview',
  'cardholders',
  'promote',
  'campaigns',
  'benefits',
  'activity',
  'analytics',
  'site',
  'card',
  'app_marketplace',
  'team',
  'audit',
  'settings',
] as const;
export type DistributorNavigationKey =
  (typeof distributorNavigationKeys)[number];

export const campaignExperienceKeys = [
  'standard',
  'community',
  'giving',
  'drops',
] as const;
export type CampaignExperienceKey = (typeof campaignExperienceKeys)[number];

export const analyticsExperienceKeys = [
  'standard',
  'commerce',
  'community',
  'giving',
] as const;
export type AnalyticsExperienceKey = (typeof analyticsExperienceKeys)[number];

export const onboardingExperienceKeys = [
  'standard',
  'commerce',
  'community',
  'giving',
  'fandom',
] as const;
export type OnboardingExperienceKey =
  (typeof onboardingExperienceKeys)[number];

const boundedLabel = z.string().trim().min(1).max(80);
const boundedDescription = z.string().trim().min(1).max(400);
const recommendationKey = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/);

export const verticalDefinitionSchemaV1 = z
  .object({
    schemaVersion: z.literal(1),
    presentation: z
      .object({
        label: boundedLabel,
        description: boundedDescription,
        iconKey: z.enum(verticalIconKeys),
      })
      .strict(),
    terminology: z
      .object({
        memberSingular: boundedLabel,
        memberPlural: boundedLabel,
        rewardSingular: boundedLabel,
        rewardPlural: boundedLabel,
        activitySingular: boundedLabel,
        activityPlural: boundedLabel,
      })
      .strict(),
    navigationLabels: z
      .partialRecord(z.enum(distributorNavigationKeys), boundedLabel)
      .default({}),
    experienceProfiles: z
      .object({
        campaigns: z.enum(campaignExperienceKeys),
        analytics: z.enum(analyticsExperienceKeys),
        onboarding: z.enum(onboardingExperienceKeys),
      })
      .strict(),
    recommendations: z
      .object({
        featureKeys: z.array(recommendationKey).max(40).default([]),
        sitePreset: z
          .object({
            key: recommendationKey,
            version: z.number().int().positive(),
          })
          .strict()
          .optional(),
        configurationTemplateKey: recommendationKey.optional(),
      })
      .strict()
      .default({ featureKeys: [] }),
  })
  .strict();

export type VerticalDefinitionV1 = z.infer<
  typeof verticalDefinitionSchemaV1
>;

export type VerticalDefinition = VerticalDefinitionV1;

export function parseVerticalDefinition(
  schemaVersion: number,
  definition: unknown
): VerticalDefinition {
  if (schemaVersion !== 1) {
    throw new VerticalValidationError(
      `Unsupported vertical definition schema version ${schemaVersion}`
    );
  }
  const result = verticalDefinitionSchemaV1.safeParse(definition);
  if (!result.success) {
    throw new VerticalValidationError(
      'Invalid vertical definition',
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }))
    );
  }
  return result.data;
}

export function assertVerticalKey(value: string) {
  if (!/^[a-z][a-z0-9_]{1,63}$/.test(value)) {
    throw new VerticalValidationError('Invalid vertical key', [
      {
        path: 'key',
        message:
          'Use 2–64 lowercase letters, numbers, and underscores, beginning with a letter',
      },
    ]);
  }
  return value;
}

export class VerticalInvariantError extends Error {
  constructor(
    message = 'Vertical operation conflicts with current state',
    public readonly code = 'vertical_conflict'
  ) {
    super(message);
    this.name = 'VerticalInvariantError';
  }
}

export class VerticalValidationError extends Error {
  constructor(
    message = 'Vertical definition is invalid',
    public readonly issues: ReadonlyArray<{
      path: string;
      message: string;
    }> = []
  ) {
    super(message);
    this.name = 'VerticalValidationError';
  }
}

export type ResolvedDistributorExperience = {
  vertical: {
    key: string;
    versionId: string;
    version: number;
    label: string;
    description: string;
    iconKey: VerticalIconKey;
  };
  terminology: VerticalDefinition['terminology'];
  navigationLabels: Partial<
    Record<DistributorNavigationKey, string>
  >;
  experienceProfiles: VerticalDefinition['experienceProfiles'];
  recommendations: VerticalDefinition['recommendations'];
};
