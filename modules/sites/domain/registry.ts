import type { z } from 'zod';
import {
  dataBindingTypes,
  sectionContentSchemas,
  sectionTypeKeys,
  siteDocumentSchema,
  sitePageTypes,
  type DataBindingType,
  type SectionTypeKey,
  type SiteDocument,
  type SitePageType,
  type SiteType,
  type SiteValidationIssue,
} from './site-document';

export type SectionCategory =
  | 'introduce'
  | 'explain'
  | 'demonstrate'
  | 'prove'
  | 'promote'
  | 'convert'
  | 'support'
  | 'legal_structural';

export type SectionRegistration = {
  type: SectionTypeKey;
  version: 1;
  name: string;
  purpose: string;
  category: SectionCategory;
  allowedSiteTypes: readonly SiteType[];
  allowedPageTypes: readonly SitePageType[];
  variants: readonly string[];
  supportedBindings: readonly DataBindingType[];
  contentSchema: z.ZodType;
  maximumPerPage?: number;
};

const bothSiteTypes = ['agency', 'distributor'] as const;
const allPageTypes = sitePageTypes;
const editorialPageTypes = [
  'home',
  'card',
  'benefits',
  'about',
  'faq',
  'signup',
  'contact',
  'content',
] as const;

function registration(
  input: Omit<SectionRegistration, 'version' | 'contentSchema'>
): SectionRegistration {
  return {
    ...input,
    version: 1,
    contentSchema: sectionContentSchemas[input.type],
  };
}

export const sectionRegistry = {
  hero: registration({
    type: 'hero',
    name: 'Hero',
    purpose: 'Introduce the page and lead to its primary action.',
    category: 'introduce',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: editorialPageTypes,
    variants: ['split', 'centered', 'media_background'],
    supportedBindings: ['card_product', 'wallet_availability'],
    maximumPerPage: 1,
  }),
  program_introduction: registration({
    type: 'program_introduction',
    name: 'Program introduction',
    purpose: 'Explain the public program in structured editorial content.',
    category: 'explain',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: editorialPageTypes,
    variants: ['contained', 'split'],
    supportedBindings: [],
  }),
  card_showcase: registration({
    type: 'card_showcase',
    name: 'Card showcase',
    purpose: 'Present public-safe card and wallet configuration.',
    category: 'demonstrate',
    allowedSiteTypes: ['distributor'],
    allowedPageTypes: ['home', 'card', 'signup'],
    variants: ['angled', 'flat', 'compact'],
    supportedBindings: ['card_product', 'wallet_availability'],
  }),
  app_showcase: registration({
    type: 'app_showcase',
    name: 'App showcase',
    purpose: 'Present the supported cardholder application experience.',
    category: 'demonstrate',
    allowedSiteTypes: ['distributor'],
    allowedPageTypes: ['home', 'card', 'benefits'],
    variants: ['phone', 'gallery'],
    supportedBindings: ['wallet_availability'],
  }),
  benefits_grid: registration({
    type: 'benefits_grid',
    name: 'Benefits grid',
    purpose: 'Explain ordered public benefits.',
    category: 'demonstrate',
    allowedSiteTypes: ['distributor'],
    allowedPageTypes: ['home', 'card', 'benefits', 'signup'],
    variants: ['cards', 'icons', 'list'],
    supportedBindings: ['published_benefits'],
  }),
  how_it_works: registration({
    type: 'how_it_works',
    name: 'How it works',
    purpose: 'Explain a process as a bounded sequence of steps.',
    category: 'explain',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: editorialPageTypes,
    variants: ['steps', 'timeline'],
    supportedBindings: [],
  }),
  eligibility: registration({
    type: 'eligibility',
    name: 'Eligibility',
    purpose: 'Explain eligibility and governed exclusions.',
    category: 'explain',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: ['home', 'card', 'faq', 'signup'],
    variants: ['checklist', 'split'],
    supportedBindings: ['eligibility_summary'],
  }),
  rewards_perks: registration({
    type: 'rewards_perks',
    name: 'Rewards and perks',
    purpose: 'Present currently approved benefits, offers, or campaigns.',
    category: 'promote',
    allowedSiteTypes: ['distributor'],
    allowedPageTypes: ['home', 'benefits', 'signup'],
    variants: ['cards', 'featured', 'list'],
    supportedBindings: [
      'published_benefits',
      'published_offers',
      'published_campaigns',
    ],
  }),
  community_impact: registration({
    type: 'community_impact',
    name: 'Community impact',
    purpose: 'Explain public impact with attributable metrics.',
    category: 'prove',
    allowedSiteTypes: ['distributor'],
    allowedPageTypes: ['home', 'benefits', 'about'],
    variants: ['story', 'metrics'],
    supportedBindings: ['public_impact_metrics'],
  }),
  statistics_proof: registration({
    type: 'statistics_proof',
    name: 'Statistics and proof',
    purpose: 'Present attributable public proof points.',
    category: 'prove',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: editorialPageTypes,
    variants: ['strip', 'grid'],
    supportedBindings: ['public_impact_metrics'],
  }),
  testimonials: registration({
    type: 'testimonials',
    name: 'Testimonials',
    purpose: 'Present consented public testimonials.',
    category: 'prove',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: ['home', 'about', 'benefits'],
    variants: ['cards', 'quote'],
    supportedBindings: [],
  }),
  logo_strip: registration({
    type: 'logo_strip',
    name: 'Logo strip',
    purpose: 'Present approved partner or customer logos.',
    category: 'prove',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: ['home', 'about', 'benefits'],
    variants: ['strip', 'grid'],
    supportedBindings: [],
  }),
  faq: registration({
    type: 'faq',
    name: 'FAQ',
    purpose: 'Answer common public questions.',
    category: 'support',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: editorialPageTypes,
    variants: ['accordion', 'columns'],
    supportedBindings: [],
  }),
  signup_form: registration({
    type: 'signup_form',
    name: 'Signup form',
    purpose: 'Present a pinned application or signup flow.',
    category: 'convert',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: ['signup'],
    variants: ['card', 'split'],
    supportedBindings: ['signup_flow'],
    maximumPerPage: 1,
  }),
  lead_contact_form: registration({
    type: 'lead_contact_form',
    name: 'Lead or contact form',
    purpose: 'Present a pinned contact flow.',
    category: 'convert',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: ['contact'],
    variants: ['card', 'split'],
    supportedBindings: ['contact_flow'],
    maximumPerPage: 1,
  }),
  cta_banner: registration({
    type: 'cta_banner',
    name: 'CTA banner',
    purpose: 'Drive one primary and optional secondary action.',
    category: 'convert',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: editorialPageTypes,
    variants: ['contained', 'full_width'],
    supportedBindings: [],
  }),
  rich_content: registration({
    type: 'rich_content',
    name: 'Rich content',
    purpose: 'Present sanitized structured editorial or legal content.',
    category: 'explain',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: allPageTypes,
    variants: ['article', 'contained'],
    supportedBindings: [],
  }),
  media_text: registration({
    type: 'media_text',
    name: 'Media and text',
    purpose: 'Pair approved media with structured editorial content.',
    category: 'explain',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: editorialPageTypes,
    variants: ['split', 'overlap'],
    supportedBindings: [],
  }),
  contact_information: registration({
    type: 'contact_information',
    name: 'Contact information',
    purpose: 'Present approved public support channels.',
    category: 'support',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: ['faq', 'contact', 'legal'],
    variants: ['card', 'list'],
    supportedBindings: [],
  }),
  legal_disclosure: registration({
    type: 'legal_disclosure',
    name: 'Legal disclosure',
    purpose: 'Present versioned legal and network disclosures.',
    category: 'legal_structural',
    allowedSiteTypes: bothSiteTypes,
    allowedPageTypes: ['signup', 'legal'],
    variants: ['document', 'notice'],
    supportedBindings: [],
  }),
} as const satisfies Record<SectionTypeKey, SectionRegistration>;

export type SiteCapabilityProfile = {
  key: string;
  version: 1;
  siteType: SiteType;
  allowedPageTypes: readonly SitePageType[];
  requiredPageTypes: readonly SitePageType[];
  allowedSectionTypes: readonly SectionTypeKey[];
  defaultPresetKey: string;
  publishingPolicyOptions: readonly ('direct' | 'agency_approval')[];
  supportedDataBindings: readonly DataBindingType[];
};

export const siteCapabilityProfiles = {
  agency: {
    key: 'agency_acquisition',
    version: 1,
    siteType: 'agency',
    allowedPageTypes: [
      'home',
      'about',
      'faq',
      'signup',
      'contact',
      'legal',
      'content',
    ],
    requiredPageTypes: ['home', 'signup', 'legal'],
    allowedSectionTypes: sectionTypeKeys.filter((type) =>
      sectionRegistry[type].allowedSiteTypes.includes('agency')
    ),
    defaultPresetKey: 'agency_acquisition',
    publishingPolicyOptions: ['direct'],
    supportedDataBindings: [
      'eligibility_summary',
      'public_impact_metrics',
      'signup_flow',
      'contact_flow',
    ],
  },
  distributor: {
    key: 'distributor_general',
    version: 1,
    siteType: 'distributor',
    allowedPageTypes: sitePageTypes,
    requiredPageTypes: ['home', 'signup', 'legal'],
    allowedSectionTypes: sectionTypeKeys,
    defaultPresetKey: 'distributor_general',
    publishingPolicyOptions: ['direct', 'agency_approval'],
    supportedDataBindings: dataBindingTypes,
  },
} as const satisfies Record<SiteType, SiteCapabilityProfile>;

const reservedPathPrefixes = [
  '/admin',
  '/api',
  '/auth',
  '/app',
  '/preview',
  '/_sites',
  '/internal',
  '/site-runtime',
] as const;

function targetKey(target: SiteDocument['fieldOwnership'][number]['target']) {
  if (target.scope === 'theme') return `theme:${target.path}`;
  if (target.scope === 'page') {
    return `page:${target.pageId}:${target.path}`;
  }
  return `section:${target.pageId}:${target.sectionId}:${target.path}`;
}

export function validateSiteDocument(
  siteType: SiteType,
  candidate: unknown
): { document?: SiteDocument; issues: SiteValidationIssue[] } {
  const parsed = siteDocumentSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      issues: parsed.error.issues.map((issue) => ({
        code: 'site.schema.invalid',
        severity: 'error',
        path: issue.path.join('.'),
        message: issue.message,
      })),
    };
  }
  const document = parsed.data as SiteDocument;
  const profile = siteCapabilityProfiles[siteType];
  const issues: SiteValidationIssue[] = [];
  for (const [pageIndex, page] of document.pages.entries()) {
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
  const pageIds = new Set<string>();
  const pagePaths = new Set<string>();
  const pageTypeCounts = new Map<SitePageType, number>();
  const sectionIds = new Set<string>();
  const anchorIds = new Set<string>();

  for (const [pageIndex, page] of document.pages.entries()) {
    const pagePath = `pages.${pageIndex}`;
    if (!(profile.allowedPageTypes as readonly SitePageType[]).includes(page.pageType)) {
      issues.push({
        code: 'site.page_type.disallowed',
        severity: 'error',
        path: `${pagePath}.pageType`,
        message: `${page.pageType} pages are not allowed for ${siteType} sites`,
      });
    }
    if (pageIds.has(page.id)) {
      issues.push({
        code: 'site.page_id.duplicate',
        severity: 'error',
        path: `${pagePath}.id`,
        message: 'Page IDs must be unique',
      });
    }
    if (pagePaths.has(page.path)) {
      issues.push({
        code: 'site.page_path.duplicate',
        severity: 'error',
        path: `${pagePath}.path`,
        message: 'Page paths must be unique',
      });
    }
    if (
      reservedPathPrefixes.some(
        (prefix) => page.path === prefix || page.path.startsWith(`${prefix}/`)
      )
    ) {
      issues.push({
        code: 'site.page_path.reserved',
        severity: 'error',
        path: `${pagePath}.path`,
        message: 'This page path is reserved by the platform',
      });
    }
    if (page.pageType === 'home' && page.path !== '/') {
      issues.push({
        code: 'site.home.path',
        severity: 'error',
        path: `${pagePath}.path`,
        message: 'The Home page path must be /',
      });
    }
    if (!page.seo.title?.trim()) {
      issues.push({
        code: 'site.seo.title_missing',
        severity: 'warning',
        path: `${pagePath}.seo.title`,
        message: 'Add a unique page title',
      });
    }
    if (!page.seo.description?.trim()) {
      issues.push({
        code: 'site.seo.description_missing',
        severity: 'warning',
        path: `${pagePath}.seo.description`,
        message: 'Add a page description',
      });
    }

    pageIds.add(page.id);
    pagePaths.add(page.path);
    pageTypeCounts.set(
      page.pageType,
      (pageTypeCounts.get(page.pageType) ?? 0) + 1
    );

    const counts = new Map<SectionTypeKey, number>();
    for (const [sectionIndex, section] of page.sections.entries()) {
      const sectionPath = `${pagePath}.sections.${sectionIndex}`;
      const definition = sectionRegistry[section.type];
      if (!profile.allowedSectionTypes.includes(section.type)) {
        issues.push({
          code: 'site.section_type.disallowed',
          severity: 'error',
          path: `${sectionPath}.type`,
          message: `${section.type} is not allowed for ${siteType} sites`,
        });
      }
      if (!definition.allowedPageTypes.includes(page.pageType)) {
        issues.push({
          code: 'site.section_placement.invalid',
          severity: 'error',
          path: `${sectionPath}.type`,
          message: `${section.type} cannot be used on a ${page.pageType} page`,
        });
      }
      if (section.definitionVersion !== definition.version) {
        issues.push({
          code: 'site.section_version.unsupported',
          severity: 'error',
          path: `${sectionPath}.definitionVersion`,
          message: 'The section definition version is unsupported',
        });
      }
      if (!definition.variants.includes(section.variant)) {
        issues.push({
          code: 'site.section_variant.invalid',
          severity: 'error',
          path: `${sectionPath}.variant`,
          message: 'The selected section variant is unsupported',
        });
      }
      if (sectionIds.has(section.id)) {
        issues.push({
          code: 'site.section_id.duplicate',
          severity: 'error',
          path: `${sectionPath}.id`,
          message: 'Section IDs must be unique across the site',
        });
      }
      sectionIds.add(section.id);
      counts.set(section.type, (counts.get(section.type) ?? 0) + 1);
      if (
        definition.maximumPerPage !== undefined &&
        counts.get(section.type)! > definition.maximumPerPage
      ) {
        issues.push({
          code: 'site.section_count.exceeded',
          severity: 'error',
          path: sectionPath,
          message: `Only ${definition.maximumPerPage} ${definition.name} section is allowed per page`,
        });
      }
      if (section.appearance.anchorId) {
        if (anchorIds.has(section.appearance.anchorId)) {
          issues.push({
            code: 'site.anchor.duplicate',
            severity: 'error',
            path: `${sectionPath}.appearance.anchorId`,
            message: 'Section anchors must be unique across the site',
          });
        }
        anchorIds.add(section.appearance.anchorId);
      }
      for (const [bindingKey, binding] of Object.entries(
        section.bindings ?? {}
      )) {
        if (!definition.supportedBindings.includes(binding.type)) {
          issues.push({
            code: 'site.binding.disallowed',
            severity: 'error',
            path: `${sectionPath}.bindings.${bindingKey}`,
            message: `${binding.type} is not supported by ${definition.name}`,
          });
        }
        if (
          !(profile.supportedDataBindings as readonly DataBindingType[]).includes(
            binding.type
          )
        ) {
          issues.push({
            code: 'site.binding.profile_disallowed',
            severity: 'error',
            path: `${sectionPath}.bindings.${bindingKey}`,
            message: `${binding.type} is not allowed for ${siteType} sites`,
          });
        }
      }
      if (
        section.enabled &&
        section.type === 'signup_form' &&
        !Object.values(section.bindings ?? {}).some(
          (binding) => binding.type === 'signup_flow'
        )
      ) {
        issues.push({
          code: 'site.signup_form.binding_missing',
          severity: 'error',
          path: `${sectionPath}.bindings`,
          message: 'An enabled signup form requires a pinned signup flow',
        });
      }
      if (
        section.enabled &&
        section.type === 'lead_contact_form' &&
        !Object.values(section.bindings ?? {}).some(
          (binding) => binding.type === 'contact_flow'
        )
      ) {
        issues.push({
          code: 'site.contact_form.binding_missing',
          severity: 'error',
          path: `${sectionPath}.bindings`,
          message: 'An enabled contact form requires a pinned contact flow',
        });
      }
    }
  }

  for (const pageType of profile.requiredPageTypes) {
    if ((pageTypeCounts.get(pageType) ?? 0) !== 1) {
      issues.push({
        code: 'site.required_page.invalid_count',
        severity: 'error',
        path: 'pages',
        message: `Exactly one ${pageType} page is required`,
      });
    }
  }
  for (const [pageType, count] of pageTypeCounts.entries()) {
    if (pageType !== 'content' && count > 1) {
      issues.push({
        code: 'site.functional_page.duplicate',
        severity: 'error',
        path: 'pages',
        message: `Only one ${pageType} page is allowed`,
      });
    }
  }

  const validateDestination = (
    destination: { type: string; pageId?: string },
    path: string
  ) => {
    if (
      destination.type === 'page' &&
      destination.pageId &&
      !pageIds.has(destination.pageId)
    ) {
      issues.push({
        code: 'site.link.page_missing',
        severity: 'error',
        path,
        message: 'The linked page does not exist',
      });
    }
  };
  const validateNavigation = (
    items: SiteDocument['navigation'],
    path: string,
    depth: number
  ) => {
    for (const [index, item] of items.entries()) {
      validateDestination(item.destination, `${path}.${index}.destination`);
      if (depth >= 1 && item.children?.length) {
        issues.push({
          code: 'site.navigation.depth',
          severity: 'error',
          path: `${path}.${index}.children`,
          message: 'Navigation nesting is not supported in version 1',
        });
      }
      if (item.children) {
        validateNavigation(item.children, `${path}.${index}.children`, depth + 1);
      }
    }
  };
  validateNavigation(document.navigation, 'navigation', 0);
  validateNavigation(document.footer.navigation, 'footer.navigation', 0);

  for (const [index, legalPageId] of document.footer.legalPageIds.entries()) {
    const page = document.pages.find(({ id }) => id === legalPageId);
    if (!page || page.pageType !== 'legal') {
      issues.push({
        code: 'site.footer.legal_page_invalid',
        severity: 'error',
        path: `footer.legalPageIds.${index}`,
        message: 'Footer legal links must reference a Legal page',
      });
    }
  }

  const ownershipTargets = new Set<string>();
  for (const [index, entry] of document.fieldOwnership.entries()) {
    const key = targetKey(entry.target);
    if (ownershipTargets.has(key)) {
      issues.push({
        code: 'site.field_ownership.duplicate',
        severity: 'error',
        path: `fieldOwnership.${index}.target`,
        message: 'A field ownership target may appear only once',
      });
    }
    ownershipTargets.add(key);
  }

  return { document, issues };
}

export function requireValidSiteDocument(
  siteType: SiteType,
  candidate: unknown
): SiteDocument {
  const validation = validateSiteDocument(siteType, candidate);
  const errors = validation.issues.filter(({ severity }) => severity === 'error');
  if (!validation.document || errors.length > 0) {
    const error = new Error('The site document is invalid');
    error.name = 'SiteValidationError';
    Object.assign(error, { issues: validation.issues });
    throw error;
  }
  return validation.document;
}
