import type {
  SectionInstance,
  SectionTypeKey,
  SiteDocument,
  SitePage,
  SitePageType,
  SiteTheme,
  SiteType,
} from './site-document';
import { requireValidSiteDocument } from './registry';

export type SitePreset = {
  key: string;
  version: 1;
  siteType: SiteType;
  name: string;
  description: string;
  status: 'active';
  pages: readonly PresetPage[];
};

type PresetPage = {
  pageType: SitePageType;
  name: string;
  path: string;
  required: boolean;
  sections: readonly SectionTypeKey[];
};

const agencyPages: readonly PresetPage[] = [
  {
    pageType: 'home',
    name: 'Home',
    path: '/',
    required: true,
    sections: [
      'hero',
      'program_introduction',
      'how_it_works',
      'statistics_proof',
      'cta_banner',
    ],
  },
  {
    pageType: 'about',
    name: 'How it works',
    path: '/about',
    required: false,
    sections: [
      'hero',
      'program_introduction',
      'how_it_works',
      'testimonials',
      'cta_banner',
    ],
  },
  {
    pageType: 'faq',
    name: 'FAQ',
    path: '/faq',
    required: false,
    sections: ['hero', 'faq', 'contact_information', 'cta_banner'],
  },
  {
    pageType: 'signup',
    name: 'Application',
    path: '/apply',
    required: true,
    sections: ['hero', 'eligibility', 'faq', 'legal_disclosure'],
  },
  {
    pageType: 'contact',
    name: 'Contact',
    path: '/contact',
    required: false,
    sections: ['hero', 'contact_information', 'faq'],
  },
  {
    pageType: 'legal',
    name: 'Legal',
    path: '/legal',
    required: true,
    sections: ['legal_disclosure', 'rich_content', 'contact_information'],
  },
];

const distributorPages: readonly PresetPage[] = [
  {
    pageType: 'home',
    name: 'Home',
    path: '/',
    required: true,
    sections: [
      'hero',
      'card_showcase',
      'benefits_grid',
      'how_it_works',
      'rewards_perks',
      'cta_banner',
    ],
  },
  {
    pageType: 'card',
    name: 'Card',
    path: '/card',
    required: false,
    sections: [
      'hero',
      'card_showcase',
      'app_showcase',
      'eligibility',
      'faq',
      'cta_banner',
    ],
  },
  {
    pageType: 'benefits',
    name: 'Benefits',
    path: '/benefits',
    required: false,
    sections: [
      'hero',
      'benefits_grid',
      'rewards_perks',
      'community_impact',
      'statistics_proof',
      'cta_banner',
    ],
  },
  {
    pageType: 'about',
    name: 'About',
    path: '/about',
    required: false,
    sections: ['hero', 'program_introduction', 'testimonials'],
  },
  {
    pageType: 'faq',
    name: 'FAQ',
    path: '/faq',
    required: false,
    sections: ['hero', 'faq', 'contact_information', 'cta_banner'],
  },
  {
    pageType: 'signup',
    name: 'Signup',
    path: '/sign-up',
    required: true,
    sections: [
      'hero',
      'eligibility',
      'benefits_grid',
      'faq',
      'legal_disclosure',
    ],
  },
  {
    pageType: 'contact',
    name: 'Contact',
    path: '/contact',
    required: false,
    sections: ['hero', 'contact_information', 'faq'],
  },
  {
    pageType: 'legal',
    name: 'Legal',
    path: '/legal',
    required: true,
    sections: ['legal_disclosure', 'rich_content', 'contact_information'],
  },
];

export const sitePresets = {
  agency_acquisition: {
    key: 'agency_acquisition',
    version: 1,
    siteType: 'agency',
    name: 'Agency acquisition',
    description: 'A complete organization-acquisition site for an Agency.',
    status: 'active',
    pages: agencyPages,
  },
  distributor_general: {
    key: 'distributor_general',
    version: 1,
    siteType: 'distributor',
    name: 'General card program',
    description: 'A complete public acquisition site for a Distributor.',
    status: 'active',
    pages: distributorPages,
  },
} as const satisfies Record<string, SitePreset>;

const defaultTheme: SiteTheme = {
  logos: {},
  colors: {
    primary: '#275EFE',
    secondary: '#17324D',
    accent: '#F2B84B',
    background: '#F7F8FA',
    surface: '#FFFFFF',
    elevatedSurface: '#FFFFFF',
    text: '#101826',
    mutedText: '#52606D',
    border: '#D8DEE6',
    success: '#147D64',
    warning: '#9A6700',
    danger: '#B42318',
  },
  typography: {
    headingFont: 'geist',
    bodyFont: 'geist',
    scale: 'default',
    headingWeight: 700,
    bodyWeight: 400,
  },
  shape: {
    radius: 'medium',
    buttonStyle: 'rounded',
    cardStyle: 'bordered',
  },
  spacing: { density: 'comfortable' },
};

const richText = (text: string) => ({
  schemaVersion: 1 as const,
  blocks: [
    {
      type: 'paragraph' as const,
      children: [{ type: 'text' as const, text, marks: [] }],
    },
  ],
});

function defaultSectionContent(
  type: SectionTypeKey,
  id: () => string,
  siteType: SiteType
): Record<string, unknown> {
  const primaryAction = {
    id: id(),
    label: siteType === 'agency' ? 'Apply now' : 'Sign up',
    destination: { type: 'action', action: 'signup' },
    style: 'primary',
  };
  const heading =
    siteType === 'agency' ? 'Build a card program with us' : 'A card for your community';
  switch (type) {
    case 'hero':
      return {
        heading,
        description:
          siteType === 'agency'
            ? 'Launch a branded program with a clear, supported path from application to public launch.'
            : 'Discover the program, understand the benefits, and take the next step when you are ready.',
        supportingPoints: [],
        primaryCta: primaryAction,
      };
    case 'program_introduction':
      return {
        heading: 'A program designed around your organization',
        body: {
          mode: 'local',
          value: richText(
            'Use this space to explain the program, its audience, and the value it creates.'
          ),
        },
        highlights: [],
      };
    case 'card_showcase':
      return {
        heading: 'Meet your card',
        description: 'A simple way to access the benefits of the program.',
        featureLabels: [],
      };
    case 'app_showcase':
      return {
        heading: 'Keep the program close',
        description: 'Access supported card and program experiences on the go.',
        features: [],
        screenshots: [],
        appStoreLinks: [],
      };
    case 'benefits_grid':
      return {
        heading: 'Benefits that matter',
        items: {
          mode: 'local',
          value: [
            {
              id: id(),
              title: 'Program access',
              description: 'A clear, convenient way to participate.',
            },
          ],
        },
      };
    case 'how_it_works':
      return {
        heading: 'How it works',
        steps: [
          {
            id: id(),
            title: 'Learn',
            description: 'Review the program and eligibility.',
          },
          {
            id: id(),
            title: 'Apply',
            description: 'Submit through the approved application or signup flow.',
          },
          {
            id: id(),
            title: 'Get started',
            description: 'Follow the next steps provided after submission.',
          },
        ],
      };
    case 'eligibility':
      return {
        heading: 'Eligibility',
        requirements: [],
        exclusions: [],
      };
    case 'rewards_perks':
      return {
        heading: 'Rewards and perks',
        manualFallback: [],
        unavailableMessage: 'Current benefits will be shared here.',
      };
    case 'community_impact':
      return {
        heading: 'Community impact',
        narrative: richText(
          'Explain how participation supports the organization and its community.'
        ),
        manualMetrics: [],
      };
    case 'statistics_proof':
      return {
        heading: 'Built for meaningful outcomes',
        items: [
          {
            id: id(),
            value: '1',
            label: 'connected program',
            sourceLabel: 'Program information',
            asOfDate: '2026-07-29',
          },
        ],
      };
    case 'testimonials':
      return {
        heading: 'What participants say',
        items: {
          mode: 'local',
          value: [
            {
              id: id(),
              quote: 'The program gives our community a clear way to participate.',
              author: 'Program participant',
              consentReference: 'preset-placeholder-replace-before-publish',
            },
          ],
        },
      };
    case 'logo_strip':
      return { heading: 'Trusted by organizations', logos: [] };
    case 'faq':
      return {
        heading: 'Frequently asked questions',
        items: {
          mode: 'local',
          value: [
            {
              id: id(),
              question: 'Who is this program for?',
              answer: richText(
                'Update this answer with the approved eligibility and audience information.'
              ),
            },
          ],
        },
      };
    case 'signup_form':
      return {
        heading: siteType === 'agency' ? 'Apply to launch' : 'Sign up',
        submitLabel: 'Continue',
        successHeading: 'Thank you',
        successMessage: 'Your information has been received.',
      };
    case 'lead_contact_form':
      return {
        heading: 'Contact us',
        submitLabel: 'Send message',
        successMessage: 'Thank you. We will be in touch.',
      };
    case 'cta_banner':
      return {
        heading: siteType === 'agency' ? 'Ready to get started?' : 'Ready to join?',
        primaryCta: primaryAction,
      };
    case 'rich_content':
      return {
        content: {
          mode: 'local',
          value: richText('Add approved public content here.'),
        },
      };
    case 'media_text':
      return {
        heading: 'Our story',
        body: richText('Tell the organization story here.'),
        media: {
          asset: {
            assetId: '00000000-0000-4000-8000-000000000001',
            alt: 'Replace this placeholder before publishing',
          },
        },
        mediaPlacement: 'left',
      };
    case 'contact_information':
      return {
        heading: 'Contact information',
        profile: {
          mode: 'local',
          value: { email: 'support@example.com' },
        },
      };
    case 'legal_disclosure':
      return {
        document: {
          mode: 'local',
          value: {
            title: 'Program disclosure',
            body: richText(
              'Replace this placeholder with the approved legal disclosure before publication.'
            ),
            documentVersion: 'preset-1',
            effectiveDate: '2026-07-29',
          },
        },
      };
  }
}

function defaultVariant(type: SectionTypeKey) {
  const variants: Record<SectionTypeKey, string> = {
    hero: 'split',
    program_introduction: 'contained',
    card_showcase: 'angled',
    app_showcase: 'phone',
    benefits_grid: 'cards',
    how_it_works: 'steps',
    eligibility: 'checklist',
    rewards_perks: 'cards',
    community_impact: 'story',
    statistics_proof: 'strip',
    testimonials: 'cards',
    logo_strip: 'strip',
    faq: 'accordion',
    signup_form: 'card',
    lead_contact_form: 'card',
    cta_banner: 'contained',
    rich_content: 'article',
    media_text: 'split',
    contact_information: 'card',
    legal_disclosure: 'document',
  };
  return variants[type];
}

export function createDefaultSiteSection(
  type: SectionTypeKey,
  siteType: SiteType,
  idFactory: () => string = () => crypto.randomUUID()
): SectionInstance {
  return {
    id: idFactory(),
    type,
    definitionVersion: 1,
    variant: defaultVariant(type),
    enabled: true,
    content: defaultSectionContent(type, idFactory, siteType),
    appearance: {
      tone: 'default',
      width: 'contained',
      spacing: 'normal',
      alignment: 'left',
    },
  };
}

export function materializeSitePreset(
  preset: SitePreset,
  input: {
    organizationName: string;
    idFactory?: () => string;
  }
): SiteDocument {
  const id = input.idFactory ?? (() => crypto.randomUUID());
  const pages: SitePage[] = preset.pages.map((page): SitePage => {
    const pageId = id();
    return {
      id: pageId,
      pageType: page.pageType,
      name: page.name,
      path: page.path,
      enabled: true,
      includeInNavigation: page.pageType !== 'legal',
      navigationLabel: page.name,
      seo: {
        title:
          page.pageType === 'home'
            ? input.organizationName
            : `${page.name} | ${input.organizationName}`,
        description: `${page.name} information from ${input.organizationName}.`,
        indexable: true,
      },
      sections: page.sections.map(
        (type): SectionInstance =>
          createDefaultSiteSection(type, preset.siteType, id)
      ),
    };
  });
  const legalPage = pages.find(({ pageType }) => pageType === 'legal')!;
  const navigation = pages
    .filter(({ includeInNavigation }) => includeInNavigation)
    .map((page) => ({
      id: id(),
      label: page.navigationLabel ?? page.name,
      destination: { type: 'page' as const, pageId: page.id },
    }));
  const document: SiteDocument = {
    schemaVersion: 1,
    theme: defaultTheme,
    navigation,
    seo: {
      titleTemplate: `%s | ${input.organizationName}`,
      defaultDescription: `Public information from ${input.organizationName}.`,
    },
    pages,
    footer: {
      navigation: [],
      legalPageIds: [legalPage.id],
      attribution: 'Powered by mCards',
      copyrightText: `© ${new Date().getUTCFullYear()} ${input.organizationName}`,
    },
    fieldOwnership: [],
  };
  return requireValidSiteDocument(preset.siteType, document);
}
