import { z } from 'zod';

export const configurationKinds = [
  'brand',
  'card_product',
  'app_composition',
  'benefit_program',
  'currency_display',
  'operational_settings',
] as const;
export type ConfigurationKind = (typeof configurationKinds)[number];

export const configurationAudiences = [
  'admin',
  'public',
  'signup',
  'cardholder',
] as const;
export type ConfigurationAudience = (typeof configurationAudiences)[number];

export const configurationVersionStatuses = [
  'pending_review',
  'approved',
  'rejected',
  'published',
  'superseded',
] as const;
export type ConfigurationVersionStatus =
  (typeof configurationVersionStatuses)[number];

export const moderationModes = ['direct', 'review_required'] as const;
export type ModerationMode = (typeof moderationModes)[number];

export const moderationSubmissionStatuses = [
  'pending',
  'approved',
  'rejected',
  'superseded',
] as const;
export type ModerationSubmissionStatus =
  (typeof moderationSubmissionStatuses)[number];

const nonEmptyText = (maximum: number) =>
  z.string().trim().min(1).max(maximum);
const optionalHttpsUrl = z.url().max(2_048).refine(
  (value) => new URL(value).protocol === 'https:',
  'An HTTPS URL is required'
).optional();
const assetReference = z.uuid().optional();
const color = z.string().regex(/^#[0-9A-F]{6}$/i);

const brandSchema = z.object({
  displayName: nonEmptyText(160),
  shortName: nonEmptyText(60).optional(),
  logoAssetId: assetReference,
  colors: z.object({
    primary: color,
    accent: color,
    background: color.default('#FFFFFF'),
  }).strict(),
  terminology: z.object({
    memberSingular: nonEmptyText(40).default('member'),
    memberPlural: nonEmptyText(40).default('members'),
    rewardSingular: nonEmptyText(40).default('reward'),
    rewardPlural: nonEmptyText(40).default('rewards'),
  }).strict().default({
    memberSingular: 'member',
    memberPlural: 'members',
    rewardSingular: 'reward',
    rewardPlural: 'rewards',
  }),
}).strict();

const cardProductSchema = z.object({
  name: nonEmptyText(120),
  description: z.string().trim().max(1_000).default(''),
  cardArtAssetId: assetReference,
  splashScreenAssetId: assetReference,
  termsUrl: optionalHttpsUrl,
  networkLabel: z.string().trim().max(80).optional(),
  providerStyling: z.object({
    gradientStart: color.nullable(),
    gradientMiddle: color.nullable(),
    gradientEnd: color.nullable(),
  }).strict().optional(),
  presentation: z.object({
    logoMark: nonEmptyText(12),
    cardholder: nonEmptyText(80),
    lastFour: z.string().regex(/^\d{4}$/),
    cardBase: color,
    cardGlow: color,
    backgroundStyle: z.enum([
      'aurora',
      'blue-glow',
      'violet-token',
      'violet-token-dark',
      'pink-haze',
      'pink-haze-dark',
      'white-mark',
      'slate-mark',
    ]).optional(),
  }).strict().optional(),
}).strict();

const appModuleV1Schema = z.object({
  key: z.string()
    .max(120)
    .regex(/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/),
  label: nonEmptyText(80),
  enabled: z.boolean(),
  order: z.number().int().min(0).max(1_000),
}).strict();

export const appInstallStates = ['available', 'preinstalled'] as const;
export type AppInstallState = (typeof appInstallStates)[number];

const appModuleV2Schema = z.object({
  key: z.string()
    .max(120)
    .regex(/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/),
  installState: z.enum(appInstallStates),
  order: z.number().int().min(0).max(1_000),
}).strict();

function uniqueAppModules<T extends { key: string; order: number }>(
  modules: T[],
  context: z.RefinementCtx
) {
  const keys = new Set<string>();
  const orders = new Set<number>();
  for (const [index, module] of modules.entries()) {
    if (keys.has(module.key)) {
      context.addIssue({
        code: 'custom',
        path: [index, 'key'],
        message: 'Module keys must be unique',
      });
    }
    if (orders.has(module.order)) {
      context.addIssue({
        code: 'custom',
        path: [index, 'order'],
        message: 'Module order values must be unique',
      });
    }
    keys.add(module.key);
    orders.add(module.order);
  }
}

const appCompositionV1Schema = z.object({
  homeTitle: nonEmptyText(120),
  supportUrl: optionalHttpsUrl,
  modules: z.array(appModuleV1Schema).max(40).superRefine(uniqueAppModules),
}).strict();

export const appCompositionV2Schema = z.object({
  homeTitle: nonEmptyText(120),
  supportUrl: optionalHttpsUrl,
  modules: z.array(appModuleV2Schema).max(40).superRefine(uniqueAppModules),
}).strict();

export type AppCompositionV1 = z.infer<typeof appCompositionV1Schema>;
export type AppCompositionV2 = z.infer<typeof appCompositionV2Schema>;

const benefitProgramSchema = z.object({
  name: nonEmptyText(120),
  summary: z.string().trim().max(2_000).default(''),
  rewardModel: z.enum(['none', 'cashback', 'points', 'custom_currency']),
  eligibilitySummary: z.string().trim().max(2_000).default(''),
  termsUrl: optionalHttpsUrl,
  customCurrency: z.object({
    everydayRate: z.number().min(0).max(1_000),
    partnerRate: z.number().min(0).max(1_000),
    welcomeBonus: z.number().min(0).max(100_000_000),
    offers: z.array(z.enum([
      'dining',
      'groceries',
      'fuel',
      'local',
    ])).max(4),
  }).strict().optional(),
}).strict();

const currencyDisplaySchema = z.object({
  code: z.string().regex(/^[A-Z][A-Z0-9]{2,11}$/),
  singularName: nonEmptyText(60),
  pluralName: nonEmptyText(60),
  symbol: nonEmptyText(12),
  precision: z.number().int().min(0).max(4),
  symbolPosition: z.enum(['prefix', 'suffix']),
  iconAssetId: assetReference,
}).strict();

const operationalSettingsSchema = z.object({
  timeZone: nonEmptyText(64).refine((value) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, 'A valid IANA time zone is required'),
  locale: z.string().regex(/^[a-z]{2,3}(?:-[A-Z]{2})?$/),
  supportEmail: z.email().max(320),
  customerSupportUrl: optionalHttpsUrl,
  statementDescriptor: z.string()
    .trim()
    .min(5)
    .max(22)
    .regex(/^[A-Z0-9 ]+$/),
}).strict();

export const configurationSchemas = {
  brand: brandSchema,
  card_product: cardProductSchema,
  app_composition: appCompositionV2Schema,
  benefit_program: benefitProgramSchema,
  currency_display: currencyDisplaySchema,
  operational_settings: operationalSettingsSchema,
} as const satisfies Record<ConfigurationKind, z.ZodType>;

export const configurationRegistry = {
  brand: {
    schemaVersion: 1,
    publishOrder: 10,
    entitlementKey: 'configuration.brand',
    audiences: configurationAudiences,
  },
  card_product: {
    schemaVersion: 1,
    publishOrder: 20,
    entitlementKey: 'configuration.card_product',
    audiences: ['admin', 'signup', 'cardholder'],
  },
  app_composition: {
    schemaVersion: 2,
    publishOrder: 30,
    entitlementKey: 'configuration.app_composition',
    audiences: ['admin', 'cardholder'],
  },
  benefit_program: {
    schemaVersion: 1,
    publishOrder: 40,
    entitlementKey: 'configuration.benefit_program',
    audiences: configurationAudiences,
  },
  currency_display: {
    schemaVersion: 1,
    publishOrder: 50,
    entitlementKey: 'configuration.currency_display',
    audiences: configurationAudiences,
  },
  operational_settings: {
    schemaVersion: 1,
    publishOrder: 60,
    entitlementKey: 'configuration.operational_settings',
    audiences: ['admin', 'signup', 'cardholder'],
  },
} as const satisfies Record<
  ConfigurationKind,
  {
    schemaVersion: number;
    publishOrder: number;
    entitlementKey: string;
    audiences: readonly ConfigurationAudience[];
  }
>;

export type ConfigurationDocument =
  | z.infer<(typeof configurationSchemas)[ConfigurationKind]>
  | AppCompositionV1;

export function parseConfigurationDocument(
  kind: ConfigurationKind,
  schemaVersion: number,
  document: unknown
): ConfigurationDocument {
  const registration = configurationRegistry[kind];
  const schema =
    kind === 'app_composition' && schemaVersion === 1
      ? appCompositionV1Schema
      : schemaVersion === registration.schemaVersion
        ? configurationSchemas[kind]
        : null;
  if (!schema) {
    throw new ConfigurationValidationError(
      `Unsupported ${kind} schema version ${schemaVersion}`
    );
  }
  const result = schema.safeParse(document);
  if (!result.success) {
    throw new ConfigurationValidationError(
      `Invalid ${kind} configuration`,
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }))
    );
  }
  return result.data;
}

/**
 * Converts every persisted app-composition version into the canonical v2
 * intent used by marketplace DTOs and provider planning. Display metadata is
 * deliberately discarded; catalog presentation is joined by stable key.
 */
export function normalizeAppCompositionDocument(
  schemaVersion: number,
  document: unknown
): AppCompositionV2 {
  const parsed = parseConfigurationDocument(
    'app_composition',
    schemaVersion,
    document
  );
  if (schemaVersion === 2) return parsed as AppCompositionV2;
  const legacy = parsed as AppCompositionV1;
  return {
    homeTitle: legacy.homeTitle,
    ...(legacy.supportUrl ? { supportUrl: legacy.supportUrl } : {}),
    modules: legacy.modules.map(({ key, enabled, order }) => ({
      key,
      installState: enabled ? 'preinstalled' : 'available',
      order,
    })),
  };
}

export function configurationKindsForAudience(
  audience: ConfigurationAudience
) {
  return configurationKinds
    .filter((kind) =>
      (configurationRegistry[kind].audiences as readonly ConfigurationAudience[])
        .includes(audience)
    )
    .sort(
      (left, right) =>
        configurationRegistry[left].publishOrder
        - configurationRegistry[right].publishOrder
    );
}

export class ConfigurationInvariantError extends Error {
  constructor(
    message = 'Configuration operation conflicts with current state',
    public readonly code = 'configuration_conflict'
  ) {
    super(message);
    this.name = 'ConfigurationInvariantError';
  }
}

export class ConfigurationValidationError extends Error {
  constructor(
    message = 'Configuration is invalid',
    public readonly issues: ReadonlyArray<{
      path: string;
      message: string;
    }> = []
  ) {
    super(message);
    this.name = 'ConfigurationValidationError';
  }
}
