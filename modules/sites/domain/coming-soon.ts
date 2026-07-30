import { requireValidSiteDocument } from './registry';
import type { SiteDocument, SiteType } from './site-document';

/**
 * Builds the public placeholder without changing the editable starter draft.
 * Required functional pages remain in the document for schema compatibility,
 * but only the placeholder home page is enabled.
 */
export function materializeComingSoonSite(
  siteType: SiteType,
  starterDocument: SiteDocument,
  organizationName: string
) {
  const document = structuredClone(starterDocument);
  const home = document.pages.find(({ pageType }) => pageType === 'home');
  if (!home) {
    throw new Error('The starter site is missing its home page');
  }

  for (const page of document.pages) {
    page.enabled = page.id === home.id;
    page.includeInNavigation = false;
    page.seo.indexable = false;
  }

  home.name = organizationName;
  home.seo.title = `${organizationName} — Coming soon`;
  home.seo.description =
    `A new online experience from ${organizationName} is coming soon.`;
  home.sections = [
    {
      id: crypto.randomUUID(),
      type: 'program_introduction',
      definitionVersion: 1,
      variant: 'contained',
      enabled: true,
      content: {
        heading: `${organizationName} is coming soon`,
        body: {
          mode: 'local',
          value: {
            schemaVersion: 1,
            blocks: [
              {
                type: 'paragraph',
                children: [
                  {
                    type: 'text',
                    text: `We’re building a new online experience for ${organizationName}. Check back soon.`,
                    marks: [],
                  },
                ],
              },
            ],
          },
        },
        highlights: [],
      },
      appearance: {
        tone: 'default',
        width: 'contained',
        spacing: 'spacious',
        alignment: 'center',
      },
    },
  ];
  document.navigation = [];
  document.footer.navigation = [];
  document.seo.titleTemplate = `%s | ${organizationName}`;
  document.seo.defaultDescription =
    `A new online experience from ${organizationName} is coming soon.`;

  return requireValidSiteDocument(siteType, document);
}
