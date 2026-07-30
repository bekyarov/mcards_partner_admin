import {
  type LinkDestination,
  type SiteDocument,
  type SiteType,
  type SiteValidationIssue,
} from './site-document';
import { validateSiteDocument } from './registry';

const placeholderPatterns = [
  /\bplaceholder\b/i,
  /\breplace this\b/i,
  /\bupdate this answer\b/i,
  /\badd approved public content\b/i,
  /\bsupport@example\.com\b/i,
] as const;

function relativeLuminance(hex: string) {
  const channels = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return (
    channels[0]! * 0.2126 +
    channels[1]! * 0.7152 +
    channels[2]! * 0.0722
  );
}

function contrastRatio(left: string, right: string) {
  const leftLuminance = relativeLuminance(left);
  const rightLuminance = relativeLuminance(right);
  return (
    (Math.max(leftLuminance, rightLuminance) + 0.05) /
    (Math.min(leftLuminance, rightLuminance) + 0.05)
  );
}

function visitStrings(
  value: unknown,
  path: string,
  visitor: (value: string, path: string) => void
) {
  if (typeof value === 'string') {
    visitor(value, path);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      visitStrings(item, `${path}.${index}`, visitor)
    );
    return;
  }
  if (typeof value !== 'object' || value === null) return;
  for (const [key, nested] of Object.entries(value)) {
    visitStrings(nested, path ? `${path}.${key}` : key, visitor);
  }
}

function visitDestinations(
  value: unknown,
  visitor: (destination: LinkDestination) => void
) {
  if (Array.isArray(value)) {
    value.forEach((item) => visitDestinations(item, visitor));
    return;
  }
  if (typeof value !== 'object' || value === null) return;
  const record = value as Record<string, unknown>;
  if (
    record.type === 'external' &&
    typeof record.url === 'string'
  ) {
    visitor(record as LinkDestination);
  }
  for (const nested of Object.values(record)) {
    visitDestinations(nested, visitor);
  }
}

export type SitePublicationValidation = {
  document?: SiteDocument;
  issues: SiteValidationIssue[];
};

/**
 * Publication validation is deliberately stricter than draft validation.
 * Presets remain editable immediately, while executable and legal placeholders
 * must be replaced before a durable public bundle can be created.
 */
export function validateSiteForPublication(
  siteType: SiteType,
  candidate: unknown
): SitePublicationValidation {
  const validation = validateSiteDocument(siteType, candidate);
  if (!validation.document) return validation;

  const document = validation.document;
  const issues = [...validation.issues];
  const enabledPages = new Map(
    document.pages
      .filter(({ enabled }) => enabled)
      .map((page) => [page.id, page])
  );

  for (const pageType of ['home', 'signup', 'legal'] as const) {
    const page = document.pages.find(
      (candidatePage) => candidatePage.pageType === pageType
    );
    if (!page?.enabled) {
      issues.push({
        code: 'site.publication.required_page_disabled',
        severity: 'error',
        path: 'pages',
        message: `The required ${pageType} page must be enabled`,
      });
    }
  }

  for (const [pageIndex, page] of document.pages.entries()) {
    if (
      page.enabled &&
      !page.sections.some(({ enabled }) => enabled)
    ) {
      issues.push({
        code: 'site.publication.page_empty',
        severity: 'error',
        path: `pages.${pageIndex}.sections`,
        message: 'An enabled page needs at least one enabled section',
      });
    }
    if (page.enabled && !page.seo.title?.trim()) {
      issues.push({
        code: 'site.publication.seo_title_missing',
        severity: 'error',
        path: `pages.${pageIndex}.seo.title`,
        message: 'Every enabled page requires a unique SEO title',
      });
    }
    if (page.enabled && !page.seo.description?.trim()) {
      issues.push({
        code: 'site.publication.seo_description_missing',
        severity: 'error',
        path: `pages.${pageIndex}.seo.description`,
        message: 'Every enabled page requires an SEO description',
      });
    }
    if (
      page.enabled &&
      page.pageType === 'legal' &&
      !page.sections.some(
        ({ enabled, type }) => enabled && type === 'legal_disclosure'
      )
    ) {
      issues.push({
        code: 'site.publication.legal_disclosure_missing',
        severity: 'error',
        path: `pages.${pageIndex}.sections`,
        message: 'The enabled Legal page requires a legal disclosure section',
      });
    }
  }

  const contrastPairs = [
    ['text', document.theme.colors.text, 'background', document.theme.colors.background],
    ['mutedText', document.theme.colors.mutedText, 'background', document.theme.colors.background],
    ['text', document.theme.colors.text, 'surface', document.theme.colors.surface],
    ['white', '#ffffff', 'primary', document.theme.colors.primary],
  ] as const;
  for (const [foregroundName, foreground, backgroundName, background] of contrastPairs) {
    if (contrastRatio(foreground, background) < 4.5) {
      issues.push({
        code: 'site.publication.color_contrast_insufficient',
        severity: 'error',
        path:
          backgroundName === 'primary'
            ? 'theme.colors.primary'
            : `theme.colors.${foregroundName}`,
        message: `${foregroundName} does not meet 4.5:1 contrast against ${backgroundName}`,
      });
    }
  }

  const checkNavigation = (
    items: SiteDocument['navigation'],
    path: string
  ) => {
    for (const [index, item] of items.entries()) {
      if (
        item.destination.type === 'page' &&
        !enabledPages.has(item.destination.pageId)
      ) {
        issues.push({
          code: 'site.publication.navigation_target_disabled',
          severity: 'error',
          path: `${path}.${index}.destination`,
          message: 'Public navigation may only link to enabled pages',
        });
      }
      if (item.children) {
        checkNavigation(item.children, `${path}.${index}.children`);
      }
    }
  };
  checkNavigation(document.navigation, 'navigation');
  checkNavigation(document.footer.navigation, 'footer.navigation');

  visitStrings(document, '', (value, path) => {
    if (placeholderPatterns.some((pattern) => pattern.test(value))) {
      issues.push({
        code: 'site.publication.placeholder_content',
        severity: 'error',
        path,
        message: 'Replace preset placeholder content before publication',
      });
    }
  });

  const signupPage = document.pages.find(
    ({ pageType, enabled }) => pageType === 'signup' && enabled
  );
  if (signupPage) {
    const hasPinnedForm = signupPage.sections.some(
      (section) =>
        section.enabled &&
        section.type === 'signup_form' &&
        Object.values(section.bindings ?? {}).some(
          ({ type }) => type === 'signup_flow'
        )
    );
    let hasExternalHandoff = false;
    visitDestinations(signupPage, () => {
      hasExternalHandoff = true;
    });
    if (!hasPinnedForm && !hasExternalHandoff) {
      issues.push({
        code: 'site.publication.signup_handoff_missing',
        severity: 'error',
        path: `pages.${document.pages.indexOf(signupPage)}`,
        message:
          'The signup page requires a pinned signup flow or approved HTTPS handoff',
      });
    }
  }

  if (document.footer.supportContentEntry) {
    issues.push({
      code: 'site.publication.footer_support_unresolved',
      severity: 'error',
      path: 'footer.supportContentEntry',
      message:
        'Footer support library content must be resolved before publication',
    });
  }

  return { document, issues };
}

export function requirePublishableSiteDocument(
  siteType: SiteType,
  candidate: unknown
) {
  const validation = validateSiteForPublication(siteType, candidate);
  const errors = validation.issues.filter(
    ({ severity }) => severity === 'error'
  );
  if (!validation.document || errors.length > 0) {
    const error = new Error('The site is not ready for publication');
    error.name = 'SiteValidationError';
    Object.assign(error, { issues: validation.issues });
    throw error;
  }
  return validation.document;
}
