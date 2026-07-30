import { z } from 'zod';

export const siteTypes = ['agency', 'distributor'] as const;
export type SiteType = (typeof siteTypes)[number];

export const siteStatuses = [
  'draft',
  'active',
  'suspended',
  'archived',
] as const;
export type SiteStatus = (typeof siteStatuses)[number];

export const sitePublicationStatuses = [
  'unpublished',
  'published',
  'changes_pending',
  'in_review',
  'approved',
  'publish_failed',
] as const;
export type SitePublicationStatus =
  (typeof sitePublicationStatuses)[number];

export const sitePageTypes = [
  'home',
  'card',
  'benefits',
  'about',
  'faq',
  'signup',
  'contact',
  'legal',
  'content',
] as const;
export type SitePageType = (typeof sitePageTypes)[number];

export const sectionTypeKeys = [
  'hero',
  'program_introduction',
  'card_showcase',
  'app_showcase',
  'benefits_grid',
  'how_it_works',
  'eligibility',
  'rewards_perks',
  'community_impact',
  'statistics_proof',
  'testimonials',
  'logo_strip',
  'faq',
  'signup_form',
  'lead_contact_form',
  'cta_banner',
  'rich_content',
  'media_text',
  'contact_information',
  'legal_disclosure',
] as const;
export type SectionTypeKey = (typeof sectionTypeKeys)[number];

export const dataBindingTypes = [
  'card_product',
  'published_benefits',
  'published_offers',
  'published_campaigns',
  'wallet_availability',
  'eligibility_summary',
  'public_impact_metrics',
  'signup_flow',
  'contact_flow',
] as const;
export type DataBindingType = (typeof dataBindingTypes)[number];

const boundedText = (maximum: number) => z.string().trim().max(maximum);
const requiredText = (maximum: number) =>
  boundedText(maximum).pipe(z.string().min(1));
const uuid = z.uuid();
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const safeHttpsUrl = z
  .url()
  .max(2_048)
  .refine((value) => new URL(value).protocol === 'https:', {
    message: 'Only HTTPS URLs are allowed',
  });
const stableKey = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/);

export const assetReferenceSchema = z
  .object({
    assetId: uuid,
    alt: boundedText(500).optional(),
    decorative: z.boolean().optional(),
    crop: z.enum(['cover', 'contain']).optional(),
    focalPoint: z
      .object({
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((asset, context) => {
    if (!asset.decorative && !asset.alt?.trim()) {
      context.addIssue({
        code: 'custom',
        path: ['alt'],
        message: 'Meaningful assets require alternative text',
      });
    }
  });
export type AssetReference = z.infer<typeof assetReferenceSchema>;

const richTextMarkSchema = z.enum(['strong', 'emphasis', 'code']);
const richTextInlineSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('text'),
      text: boundedText(20_000),
      marks: z.array(richTextMarkSchema).max(3).default([]),
    })
    .strict(),
  z
    .object({
      type: z.literal('link'),
      text: requiredText(2_000),
      href: safeHttpsUrl,
      marks: z.array(richTextMarkSchema).max(3).default([]),
    })
    .strict(),
  z.object({ type: z.literal('line_break') }).strict(),
]);

const richTextBlockSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('paragraph'),
      children: z.array(richTextInlineSchema).max(500),
    })
    .strict(),
  z
    .object({
      type: z.literal('heading'),
      level: z.number().int().min(2).max(4),
      children: z.array(richTextInlineSchema).min(1).max(100),
    })
    .strict(),
  z
    .object({
      type: z.enum(['bullet_list', 'ordered_list']),
      items: z
        .array(z.array(richTextInlineSchema).min(1).max(100))
        .min(1)
        .max(100),
    })
    .strict(),
  z
    .object({
      type: z.literal('blockquote'),
      children: z.array(richTextInlineSchema).min(1).max(100),
    })
    .strict(),
]);

export const richTextDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    blocks: z.array(richTextBlockSchema).max(500),
  })
  .strict();
export type RichTextDocument = z.infer<typeof richTextDocumentSchema>;

export const linkDestinationSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('page'),
      pageId: uuid,
      anchor: z
        .string()
        .max(80)
        .regex(/^[a-z][a-z0-9-]*$/)
        .optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal('action'),
      action: z.enum(['signup', 'contact', 'login']),
    })
    .strict(),
  z
    .object({
      type: z.literal('external'),
      url: safeHttpsUrl,
    })
    .strict(),
]);
export type LinkDestination = z.infer<typeof linkDestinationSchema>;

const callToActionSchema = z
  .object({
    id: uuid,
    label: requiredText(120),
    destination: linkDestinationSchema,
    style: z.enum(['primary', 'secondary', 'text']).default('primary'),
  })
  .strict();

const mediaContentSchema = z
  .object({
    asset: assetReferenceSchema,
    caption: boundedText(500).optional(),
  })
  .strict();

const contentValue = <T extends z.ZodType>(valueSchema: T) =>
  z.discriminatedUnion('mode', [
    z.object({ mode: z.literal('local'), value: valueSchema }).strict(),
    z
      .object({
        mode: z.literal('library'),
        entryId: uuid,
        entryVersionId: uuid,
      })
      .strict(),
  ]);

const benefitItemSchema = z
  .object({
    id: uuid,
    title: requiredText(160),
    description: boundedText(2_000).optional(),
    icon: assetReferenceSchema.optional(),
    image: assetReferenceSchema.optional(),
    destination: linkDestinationSchema.optional(),
  })
  .strict();

const statisticItemSchema = z
  .object({
    id: uuid,
    value: requiredText(60),
    label: requiredText(160),
    sourceLabel: boundedText(240).optional(),
    asOfDate: z.iso.date().optional(),
  })
  .strict();

const contactProfileSchema = z
  .object({
    email: z.email().max(320).optional(),
    phone: z.string().trim().min(3).max(32).optional(),
    address: boundedText(1_000).optional(),
    hours: boundedText(1_000).optional(),
    socialLinks: z
      .array(
        z
          .object({
            id: uuid,
            label: requiredText(80),
            url: safeHttpsUrl,
          })
          .strict()
      )
      .max(20)
      .optional(),
  })
  .strict();

const legalDocumentSchema = z
  .object({
    title: requiredText(200),
    body: richTextDocumentSchema,
    documentVersion: requiredText(80),
    effectiveDate: z.iso.date(),
  })
  .strict();

export const sectionContentSchemas = {
  hero: z
    .object({
      eyebrow: boundedText(120).optional(),
      heading: requiredText(200),
      description: requiredText(2_000),
      supportingPoints: z
        .array(
          z.object({ id: uuid, text: requiredText(300) }).strict()
        )
        .max(8)
        .default([]),
      primaryCta: callToActionSchema,
      secondaryCta: callToActionSchema.optional(),
      media: mediaContentSchema.optional(),
      trustAttribution: boundedText(300).optional(),
    })
    .strict(),
  program_introduction: z
    .object({
      heading: requiredText(200),
      body: contentValue(richTextDocumentSchema),
      highlights: z
        .array(
          z
            .object({
              id: uuid,
              title: requiredText(160),
              description: boundedText(1_000).optional(),
            })
            .strict()
        )
        .max(12),
      media: mediaContentSchema.optional(),
    })
    .strict(),
  card_showcase: z
    .object({
      heading: boundedText(200).optional(),
      description: boundedText(2_000).optional(),
      featureLabels: z
        .array(
          z.object({ id: uuid, label: requiredText(120) }).strict()
        )
        .max(12),
      supportingCta: callToActionSchema.optional(),
    })
    .strict(),
  app_showcase: z
    .object({
      heading: requiredText(200),
      description: boundedText(2_000).optional(),
      features: z
        .array(
          z
            .object({
              id: uuid,
              title: requiredText(160),
              description: boundedText(1_000).optional(),
            })
            .strict()
        )
        .max(12),
      screenshots: z.array(assetReferenceSchema).max(8),
      appStoreLinks: z
        .array(
          z
            .object({
              id: uuid,
              store: z.enum(['apple', 'google']),
              url: safeHttpsUrl,
            })
            .strict()
        )
        .max(2),
    })
    .strict(),
  benefits_grid: z
    .object({
      heading: requiredText(200),
      description: boundedText(2_000).optional(),
      items: contentValue(z.array(benefitItemSchema).min(1).max(24)),
    })
    .strict(),
  how_it_works: z
    .object({
      heading: requiredText(200),
      description: boundedText(2_000).optional(),
      steps: z
        .array(
          z
            .object({
              id: uuid,
              title: requiredText(160),
              description: requiredText(1_000),
              icon: assetReferenceSchema.optional(),
              destination: linkDestinationSchema.optional(),
            })
            .strict()
        )
        .min(3)
        .max(6),
    })
    .strict(),
  eligibility: z
    .object({
      heading: requiredText(200),
      description: boundedText(2_000).optional(),
      requirements: z
        .array(z.object({ id: uuid, text: requiredText(500) }).strict())
        .max(30),
      exclusions: z
        .array(z.object({ id: uuid, text: requiredText(500) }).strict())
        .max(30),
      governedDisclosure: contentValue(richTextDocumentSchema).optional(),
    })
    .strict(),
  rewards_perks: z
    .object({
      heading: requiredText(200),
      description: boundedText(2_000).optional(),
      manualFallback: z.array(benefitItemSchema).max(24),
      unavailableMessage: boundedText(500).optional(),
    })
    .strict(),
  community_impact: z
    .object({
      heading: requiredText(200),
      narrative: richTextDocumentSchema,
      allocationDescription: boundedText(2_000).optional(),
      manualMetrics: z.array(statisticItemSchema).max(12),
    })
    .strict(),
  statistics_proof: z
    .object({
      heading: boundedText(200).optional(),
      items: z.array(statisticItemSchema).min(1).max(12),
    })
    .strict(),
  testimonials: z
    .object({
      heading: boundedText(200).optional(),
      items: contentValue(
        z
          .array(
            z
              .object({
                id: uuid,
                quote: requiredText(2_000),
                author: requiredText(160),
                role: boundedText(160).optional(),
                organization: boundedText(160).optional(),
                image: assetReferenceSchema.optional(),
                consentReference: requiredText(240),
              })
              .strict()
          )
          .min(1)
          .max(20)
      ),
    })
    .strict(),
  logo_strip: z
    .object({
      heading: boundedText(200).optional(),
      logos: z
        .array(
          z
            .object({
              id: uuid,
              asset: assetReferenceSchema,
              accessibleLabel: requiredText(160),
              destination: linkDestinationSchema.optional(),
            })
            .strict()
        )
        .min(1)
        .max(30),
    })
    .strict(),
  faq: z
    .object({
      heading: requiredText(200),
      introduction: boundedText(2_000).optional(),
      items: contentValue(
        z
          .array(
            z
              .object({
                id: uuid,
                question: requiredText(500),
                answer: richTextDocumentSchema,
              })
              .strict()
          )
          .min(1)
          .max(100)
      ),
    })
    .strict(),
  signup_form: z
    .object({
      heading: requiredText(200),
      description: boundedText(2_000).optional(),
      submitLabel: requiredText(80),
      successHeading: requiredText(200),
      successMessage: requiredText(2_000),
      successDestination: linkDestinationSchema.optional(),
    })
    .strict(),
  lead_contact_form: z
    .object({
      heading: requiredText(200),
      description: boundedText(2_000).optional(),
      submitLabel: requiredText(80),
      successMessage: requiredText(2_000),
    })
    .strict(),
  cta_banner: z
    .object({
      heading: requiredText(200),
      body: boundedText(2_000).optional(),
      primaryCta: callToActionSchema,
      secondaryCta: callToActionSchema.optional(),
      image: assetReferenceSchema.optional(),
    })
    .strict(),
  rich_content: z
    .object({
      content: contentValue(richTextDocumentSchema),
    })
    .strict(),
  media_text: z
    .object({
      heading: requiredText(200),
      body: richTextDocumentSchema,
      media: mediaContentSchema,
      mediaPlacement: z.enum(['left', 'right']),
    })
    .strict(),
  contact_information: z
    .object({
      heading: requiredText(200),
      profile: contentValue(contactProfileSchema),
    })
    .strict(),
  legal_disclosure: z
    .object({
      document: contentValue(legalDocumentSchema),
      attribution: boundedText(500).optional(),
    })
    .strict(),
} as const satisfies Record<SectionTypeKey, z.ZodType>;

export const sectionAppearanceSchema = z
  .object({
    tone: z
      .enum(['default', 'subtle', 'brand', 'contrast', 'image'])
      .optional(),
    width: z.enum(['contained', 'wide', 'full']).optional(),
    spacing: z
      .enum(['none', 'compact', 'normal', 'spacious'])
      .optional(),
    alignment: z.enum(['left', 'center']).optional(),
    anchorId: z
      .string()
      .max(80)
      .regex(/^[a-z][a-z0-9-]*$/)
      .optional(),
    backgroundAsset: assetReferenceSchema.optional(),
  })
  .strict();
export type SectionAppearance = z.infer<typeof sectionAppearanceSchema>;

const bindingEmptyStateSchema = z
  .enum(['hide_section', 'show_message', 'use_fallback'])
  .default('hide_section');

const bindingBase = {
  emptyState: bindingEmptyStateSchema,
} as const;

export const dataBindingSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('card_product'),
      configurationVersionId: uuid,
      ...bindingBase,
    })
    .strict(),
  z
    .object({
      type: z.literal('published_benefits'),
      programConfigurationVersionId: uuid,
      categoryKeys: z.array(stableKey).max(30).optional(),
      limit: z.number().int().min(1).max(100).optional(),
      sort: z.enum(['priority', 'title']),
      ...bindingBase,
    })
    .strict(),
  z
    .object({
      type: z.literal('published_offers'),
      offerVersionIds: z.array(uuid).min(1).max(100),
      ...bindingBase,
    })
    .strict(),
  z
    .object({
      type: z.literal('published_campaigns'),
      campaignVersionIds: z.array(uuid).min(1).max(100),
      ...bindingBase,
    })
    .strict(),
  z
    .object({
      type: z.literal('wallet_availability'),
      appConfigurationVersionId: uuid,
      ...bindingBase,
    })
    .strict(),
  z
    .object({
      type: z.literal('eligibility_summary'),
      signupFlowVersionId: uuid,
      ...bindingBase,
    })
    .strict(),
  z
    .object({
      type: z.literal('public_impact_metrics'),
      organizationId: uuid,
      metricKeys: z.array(stableKey).min(1).max(30),
      asOfDate: z.iso.date().optional(),
      limit: z.number().int().min(1).max(30).optional(),
      ...bindingBase,
    })
    .strict(),
  z
    .object({
      type: z.literal('signup_flow'),
      signupFlowVersionId: uuid,
      ...bindingBase,
    })
    .strict(),
  z
    .object({
      type: z.literal('contact_flow'),
      contactFlowVersionId: uuid,
      ...bindingBase,
    })
    .strict(),
]);
export type DataBinding = z.infer<typeof dataBindingSchema>;

const sectionInstanceBaseSchema = z
  .object({
    id: uuid,
    type: z.enum(sectionTypeKeys),
    definitionVersion: z.number().int().positive(),
    variant: stableKey,
    enabled: z.boolean(),
    content: z.unknown(),
    bindings: z.record(stableKey, dataBindingSchema).optional(),
    appearance: sectionAppearanceSchema,
  })
  .strict();

export type SectionInstance = Omit<
  z.infer<typeof sectionInstanceBaseSchema>,
  'content'
> & {
  content: Record<string, unknown>;
};

export const pageSeoSchema = z
  .object({
    title: boundedText(200).optional(),
    description: boundedText(500).optional(),
    socialImage: assetReferenceSchema.optional(),
    indexable: z.boolean().default(true),
  })
  .strict();

export const sitePageSchema = z
  .object({
    id: uuid,
    pageType: z.enum(sitePageTypes),
    name: requiredText(120),
    path: z
      .string()
      .min(1)
      .max(240)
      .regex(/^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/?)*$/),
    enabled: z.boolean(),
    includeInNavigation: z.boolean(),
    navigationLabel: boundedText(80).optional(),
    seo: pageSeoSchema,
    sections: z.array(sectionInstanceBaseSchema).max(100),
  })
  .strict();
export type SitePage = Omit<z.infer<typeof sitePageSchema>, 'sections'> & {
  sections: SectionInstance[];
};

export const navigationItemSchema: z.ZodType<NavigationItem> = z.lazy(() =>
  z
    .object({
      id: uuid,
      label: requiredText(80),
      destination: linkDestinationSchema,
      children: z.array(navigationItemSchema).max(10).optional(),
    })
    .strict()
);
export type NavigationItem = {
  id: string;
  label: string;
  destination: LinkDestination;
  children?: NavigationItem[];
};

export const siteThemeSchema = z
  .object({
    logos: z
      .object({
        primary: assetReferenceSchema.optional(),
        alternate: assetReferenceSchema.optional(),
        mark: assetReferenceSchema.optional(),
        favicon: assetReferenceSchema.optional(),
      })
      .strict(),
    colors: z
      .object({
        primary: color,
        secondary: color,
        accent: color,
        background: color,
        surface: color,
        elevatedSurface: color,
        text: color,
        mutedText: color,
        border: color,
        success: color,
        warning: color,
        danger: color,
      })
      .strict(),
    typography: z
      .object({
        headingFont: stableKey,
        bodyFont: stableKey,
        scale: z.enum(['compact', 'default', 'expressive']),
        headingWeight: z.number().int().min(400).max(900),
        bodyWeight: z.number().int().min(300).max(700),
      })
      .strict(),
    shape: z
      .object({
        radius: z.enum(['none', 'small', 'medium', 'large']),
        buttonStyle: z.enum(['square', 'rounded', 'pill']),
        cardStyle: z.enum(['flat', 'bordered', 'elevated']),
      })
      .strict(),
    spacing: z
      .object({ density: z.enum(['compact', 'comfortable', 'spacious']) })
      .strict(),
  })
  .strict();
export type SiteTheme = z.infer<typeof siteThemeSchema>;

const fieldOwnershipSourceSchema = z
  .object({
    resourceType: z.literal('governed_site_package'),
    resourceId: uuid,
    versionId: uuid,
    sourcePath: z.string().min(1).max(500),
  })
  .strict();

const fieldOwnershipSchema = z.discriminatedUnion('mode', [
  z
    .object({
      mode: z.literal('inherited'),
      source: fieldOwnershipSourceSchema,
      allowOverride: z.boolean().default(true),
    })
    .strict(),
  z.object({ mode: z.literal('overridden') }).strict(),
  z
    .object({
      mode: z.literal('locked'),
      source: fieldOwnershipSourceSchema,
    })
    .strict(),
]);

const fieldTargetSchema = z.discriminatedUnion('scope', [
  z
    .object({
      scope: z.literal('theme'),
      path: z.string().min(1).max(500),
    })
    .strict(),
  z
    .object({
      scope: z.literal('page'),
      pageId: uuid,
      path: z.string().min(1).max(500),
    })
    .strict(),
  z
    .object({
      scope: z.literal('section'),
      pageId: uuid,
      sectionId: uuid,
      path: z.string().min(1).max(500),
    })
    .strict(),
]);

export const siteDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    theme: siteThemeSchema,
    navigation: z.array(navigationItemSchema).max(30),
    seo: z
      .object({
        titleTemplate: boundedText(200).optional(),
        defaultDescription: boundedText(500).optional(),
        defaultSocialImage: assetReferenceSchema.optional(),
      })
      .strict(),
    pages: z.array(sitePageSchema).min(1).max(30),
    footer: z
      .object({
        navigation: z.array(navigationItemSchema).max(30),
        legalPageIds: z.array(uuid).min(1).max(10),
        supportContentEntry: z
          .object({ entryId: uuid, entryVersionId: uuid })
          .strict()
          .optional(),
        attribution: boundedText(500).optional(),
        copyrightText: boundedText(300).optional(),
      })
      .strict(),
    fieldOwnership: z
      .array(
        z
          .object({
            target: fieldTargetSchema,
            ownership: fieldOwnershipSchema,
          })
          .strict()
      )
      .max(2_000),
  })
  .strict();
export type SiteDocument = Omit<
  z.infer<typeof siteDocumentSchema>,
  'pages'
> & {
  pages: SitePage[];
};

export type SiteValidationIssue = {
  code: string;
  severity: 'error' | 'warning';
  path: string;
  message: string;
};

export class SiteValidationError extends Error {
  constructor(
    message = 'The site document is invalid',
    public readonly issues: readonly SiteValidationIssue[] = []
  ) {
    super(message);
    this.name = 'SiteValidationError';
  }
}

export function parseSiteDocument(document: unknown): SiteDocument {
  const parsed = siteDocumentSchema.safeParse(document);
  if (!parsed.success) {
    throw new SiteValidationError(
      'The site document schema is invalid',
      parsed.error.issues.map((issue) => ({
        code: 'site.schema.invalid',
        severity: 'error' as const,
        path: issue.path.join('.'),
        message: issue.message,
      }))
    );
  }

  const issues: SiteValidationIssue[] = [];
  for (const [pageIndex, page] of parsed.data.pages.entries()) {
    for (const [sectionIndex, section] of page.sections.entries()) {
      const content = sectionContentSchemas[section.type].safeParse(
        section.content
      );
      if (!content.success) {
        for (const issue of content.error.issues) {
          issues.push({
            code: 'site.section_content.invalid',
            severity: 'error',
            path: [
              'pages',
              pageIndex,
              'sections',
              sectionIndex,
              'content',
              ...issue.path,
            ].join('.'),
            message: issue.message,
          });
        }
      }
    }
  }
  if (issues.length > 0) throw new SiteValidationError(undefined, issues);
  return parsed.data as SiteDocument;
}
