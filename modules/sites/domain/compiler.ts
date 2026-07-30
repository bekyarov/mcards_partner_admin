import { canonicalSha256 } from '@/platform/idempotency';
import {
  type AssetReference,
  type DataBinding,
  type SectionInstance,
  type SiteDocument,
  type SitePage,
  type SiteType,
} from './site-document';
import {
  requireValidSiteDocument,
  sectionRegistry,
  siteCapabilityProfiles,
} from './registry';

export type CompiledAssetReference = {
  assetId: string;
  usages: Array<{
    pageId?: string;
    sectionId?: string;
    fieldPath: string;
  }>;
};

export type CompiledBindingReference = {
  pageId: string;
  sectionId: string;
  bindingKey: string;
  behavior: 'snapshot' | 'dynamic';
  binding: DataBinding;
  snapshotValue?: unknown;
  cachePolicy?: {
    maxAgeSeconds: number;
    staleWhileRevalidateSeconds: number;
  };
  degradedBehavior: 'hide_section' | 'show_message' | 'use_fallback';
};

export type CompiledRendererReference = {
  sectionType: SectionInstance['type'];
  definitionVersion: number;
};

export type CompiledProgramPresentation = {
  brand?: {
    sourceVersionId: string;
    document: Record<string, unknown>;
  };
  cardProduct?: {
    sourceVersionId: string;
    document: Record<string, unknown>;
  };
  appComposition?: {
    sourceVersionId: string;
    document: Record<string, unknown>;
  };
};

export type CompiledPage = SitePage & {
  canonicalPath: string;
  metadata: {
    title: string;
    description: string;
    indexable: boolean;
    socialImage?: AssetReference;
  };
};

export type PublishedSiteBundle = {
  siteId: string;
  ownerOrganizationId: string;
  siteType: SiteType;
  versionId: string;
  versionNumber: number;
  schemaVersion: number;
  capabilityProfileKey: string;
  capabilityProfileVersion: number;
  contentHash: string;
  compiledAt: string;
  pagesByPath: Record<string, CompiledPage>;
  navigation: SiteDocument['navigation'];
  footer: SiteDocument['footer'];
  theme: SiteDocument['theme'];
  programPresentation?: CompiledProgramPresentation;
  contentProvenance: SiteDocument['fieldOwnership'];
  assetManifest: CompiledAssetReference[];
  bindingManifest: CompiledBindingReference[];
  metadataManifest: {
    titleTemplate?: string;
    defaultDescription?: string;
    defaultSocialImage?: AssetReference;
    sitemapPaths: string[];
    hasFaqStructuredData: boolean;
  };
  rendererManifest: CompiledRendererReference[];
  provenance: {
    preset?: { key: string; version: number };
    sourceDraftId: string;
    sourceDraftRevision: number;
    moderationPolicyVersionId?: string;
    moderationSubmissionId?: string;
    moderationDecisionId?: string;
    rollbackOfVersionId?: string;
  };
};

export type BindingResolution = {
  behavior: 'snapshot' | 'dynamic';
  snapshotValue?: unknown;
  cachePolicy?: {
    maxAgeSeconds: number;
    staleWhileRevalidateSeconds: number;
  };
};

export type CompileSiteBundleInput = {
  siteId: string;
  ownerOrganizationId: string;
  siteType: SiteType;
  versionId: string;
  versionNumber: number;
  compiledAt: string;
  document: unknown;
  preset?: { key: string; version: number };
  sourceDraftId: string;
  sourceDraftRevision: number;
  moderationPolicyVersionId?: string;
  moderationSubmissionId?: string;
  moderationDecisionId?: string;
  rollbackOfVersionId?: string;
  programPresentation?: CompiledProgramPresentation;
  bindingResolutions?: Readonly<
    Record<string, BindingResolution>
  >;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function collectAssets(
  value: unknown,
  path: string,
  usage: { pageId?: string; sectionId?: string },
  manifest: Map<string, CompiledAssetReference>
) {
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      collectAssets(item, `${path}.${index}`, usage, manifest)
    );
    return;
  }
  if (!isRecord(value)) return;
  if (
    typeof value.assetId === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value.assetId
    )
  ) {
    const existing = manifest.get(value.assetId) ?? {
      assetId: value.assetId,
      usages: [],
    };
    existing.usages.push({ ...usage, fieldPath: path });
    manifest.set(value.assetId, existing);
  }
  for (const [key, nested] of Object.entries(value)) {
    collectAssets(nested, path ? `${path}.${key}` : key, usage, manifest);
  }
}

function compilePage(page: SitePage): CompiledPage {
  return {
    ...page,
    canonicalPath: page.path,
    metadata: {
      title: page.seo.title ?? page.name,
      description: page.seo.description ?? '',
      indexable: page.seo.indexable,
      ...(page.seo.socialImage
        ? { socialImage: page.seo.socialImage }
        : {}),
    },
  };
}

export async function compileSiteBundle(
  input: CompileSiteBundleInput
): Promise<PublishedSiteBundle> {
  const document = requireValidSiteDocument(input.siteType, input.document);
  const profile = siteCapabilityProfiles[input.siteType];
  const pagesByPath = Object.fromEntries(
    document.pages
      .filter(({ enabled }) => enabled)
      .map((page) => [page.path, compilePage(page)])
  );
  const assets = new Map<string, CompiledAssetReference>();
  const bindingManifest: CompiledBindingReference[] = [];
  const renderers = new Map<string, CompiledRendererReference>();

  collectAssets(document.theme, 'theme', {}, assets);
  collectAssets(document.seo, 'seo', {}, assets);
  collectAssets(document.footer, 'footer', {}, assets);

  for (const page of document.pages) {
    collectAssets(page.seo, 'seo', { pageId: page.id }, assets);
    for (const section of page.sections) {
      collectAssets(
        section.content,
        'content',
        { pageId: page.id, sectionId: section.id },
        assets
      );
      collectAssets(
        section.appearance,
        'appearance',
        { pageId: page.id, sectionId: section.id },
        assets
      );
      renderers.set(`${section.type}:${section.definitionVersion}`, {
        sectionType: section.type,
        definitionVersion: section.definitionVersion,
      });
      for (const [bindingKey, binding] of Object.entries(
        section.bindings ?? {}
      )) {
        const resolutionKey = `${page.id}:${section.id}:${bindingKey}`;
        const resolution = input.bindingResolutions?.[resolutionKey] ?? {
          behavior: 'snapshot' as const,
        };
        bindingManifest.push({
          pageId: page.id,
          sectionId: section.id,
          bindingKey,
          behavior: resolution.behavior,
          binding,
          degradedBehavior: binding.emptyState,
          ...(resolution.snapshotValue !== undefined
            ? { snapshotValue: resolution.snapshotValue }
            : {}),
          ...(resolution.cachePolicy
            ? { cachePolicy: resolution.cachePolicy }
            : {}),
        });
      }
    }
  }

  const renderPayload = {
    schemaVersion: document.schemaVersion,
    capabilityProfileKey: profile.key,
    capabilityProfileVersion: profile.version,
    pagesByPath,
    navigation: document.navigation,
    footer: document.footer,
    theme: document.theme,
    ...(input.programPresentation
      ? { programPresentation: input.programPresentation }
      : {}),
    contentProvenance: document.fieldOwnership,
    assetManifest: [...assets.values()].sort((left, right) =>
      left.assetId.localeCompare(right.assetId)
    ),
    bindingManifest: bindingManifest.sort((left, right) =>
      `${left.pageId}:${left.sectionId}:${left.bindingKey}`.localeCompare(
        `${right.pageId}:${right.sectionId}:${right.bindingKey}`
      )
    ),
    metadataManifest: {
      ...(document.seo.titleTemplate
        ? { titleTemplate: document.seo.titleTemplate }
        : {}),
      ...(document.seo.defaultDescription
        ? { defaultDescription: document.seo.defaultDescription }
        : {}),
      ...(document.seo.defaultSocialImage
        ? { defaultSocialImage: document.seo.defaultSocialImage }
        : {}),
      sitemapPaths: Object.values(pagesByPath)
        .filter(({ metadata }) => metadata.indexable)
        .map(({ canonicalPath }) => canonicalPath)
        .sort(),
      hasFaqStructuredData: Object.values(pagesByPath).some((page) =>
        page.sections.some(
          ({ type, enabled }) => enabled && type === 'faq'
        )
      ),
    },
    rendererManifest: [...renderers.values()].sort((left, right) =>
      `${left.sectionType}:${left.definitionVersion}`.localeCompare(
        `${right.sectionType}:${right.definitionVersion}`
      )
    ),
  };
  const contentHash = await canonicalSha256(renderPayload);
  const unsignedBundle = {
    siteId: input.siteId,
    ownerOrganizationId: input.ownerOrganizationId,
    siteType: input.siteType,
    versionId: input.versionId,
    versionNumber: input.versionNumber,
    compiledAt: input.compiledAt,
    ...renderPayload,
    provenance: {
      ...(input.preset ? { preset: input.preset } : {}),
      sourceDraftId: input.sourceDraftId,
      sourceDraftRevision: input.sourceDraftRevision,
      ...(input.moderationPolicyVersionId
        ? { moderationPolicyVersionId: input.moderationPolicyVersionId }
        : {}),
      ...(input.moderationSubmissionId
        ? { moderationSubmissionId: input.moderationSubmissionId }
        : {}),
      ...(input.moderationDecisionId
        ? { moderationDecisionId: input.moderationDecisionId }
        : {}),
      ...(input.rollbackOfVersionId
        ? { rollbackOfVersionId: input.rollbackOfVersionId }
        : {}),
    },
  };
  return { ...unsignedBundle, contentHash };
}

export function supportsCompiledBundle(bundle: PublishedSiteBundle) {
  if (bundle.schemaVersion !== 1) return false;
  if (
    bundle.capabilityProfileVersion !==
    siteCapabilityProfiles[bundle.siteType].version
  ) {
    return false;
  }
  return bundle.rendererManifest.every(
    ({ sectionType, definitionVersion }) =>
      sectionRegistry[sectionType]?.version === definitionVersion
  );
}
