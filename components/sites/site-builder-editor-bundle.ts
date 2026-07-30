import type {
  CompiledPage,
  CompiledProgramPresentation,
  PublishedSiteBundle,
} from "@/modules/sites/domain/compiler";
import type {
  SiteDocument,
  SiteType,
} from "@/modules/sites/domain/site-document";

function compileEditorPage(
  page: SiteDocument["pages"][number]
): CompiledPage {
  return {
    ...page,
    canonicalPath: page.path,
    metadata: {
      title: page.seo.title ?? page.name,
      description: page.seo.description ?? "",
      indexable: page.seo.indexable,
      ...(page.seo.socialImage
        ? { socialImage: page.seo.socialImage }
        : {}),
    },
  };
}

/**
 * Projects an in-memory draft into the public renderer contract without
 * claiming it is a publishable, immutable bundle. Publication still uses the
 * authoritative compiler and exact persisted revision.
 */
export function createSiteBuilderEditorBundle({
  document,
  organizationId,
  siteId,
  siteType,
  revision,
  programPresentation,
}: {
  document: SiteDocument;
  organizationId: string;
  siteId: string;
  siteType: SiteType;
  revision: number;
  programPresentation?: CompiledProgramPresentation;
}): PublishedSiteBundle {
  const pagesByPath = Object.fromEntries(
    document.pages.map((page) => [page.path, compileEditorPage(page)])
  );

  return {
    siteId,
    ownerOrganizationId: organizationId,
    siteType,
    versionId: `editor-revision-${revision}`,
    versionNumber: revision,
    schemaVersion: document.schemaVersion,
    capabilityProfileKey: `${siteType}_public_site`,
    capabilityProfileVersion: 1,
    contentHash: "unsaved-editor-draft",
    compiledAt: new Date(0).toISOString(),
    pagesByPath,
    navigation: document.navigation,
    footer: document.footer,
    theme: document.theme,
    ...(programPresentation ? { programPresentation } : {}),
    contentProvenance: document.fieldOwnership,
    assetManifest: [],
    bindingManifest: document.pages.flatMap((page) =>
      page.sections.flatMap((section) =>
        Object.entries(section.bindings ?? {}).map(([bindingKey, binding]) => ({
          pageId: page.id,
          sectionId: section.id,
          bindingKey,
          behavior: "snapshot" as const,
          binding,
          degradedBehavior: binding.emptyState,
        }))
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
      sitemapPaths: document.pages
        .filter((page) => page.enabled && page.seo.indexable)
        .map((page) => page.path),
      hasFaqStructuredData: document.pages.some((page) =>
        page.sections.some(
          (section) => section.enabled && section.type === "faq"
        )
      ),
    },
    rendererManifest: [
      ...new Map(
        document.pages
          .flatMap((page) => page.sections)
          .map((section) => [
            `${section.type}:${section.definitionVersion}`,
            {
              sectionType: section.type,
              definitionVersion: section.definitionVersion,
            },
          ])
      ).values(),
    ],
    provenance: {
      sourceDraftId: `editor-${siteId}`,
      sourceDraftRevision: revision,
    },
  };
}
