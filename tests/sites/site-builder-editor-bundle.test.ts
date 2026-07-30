import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createSiteBuilderEditorBundle } from "@/components/sites/site-builder-editor-bundle";
import { PublicSite } from "@/components/sites/public-site";
import {
  materializeSitePreset,
  sitePresets,
} from "@/modules/sites/domain/presets";

describe("site builder editor bundle", () => {
  it("projects unsaved Agency drafts through the public renderer contract", () => {
    const document = materializeSitePreset(sitePresets.agency_acquisition, {
      organizationName: "Preview Agency",
    });
    document.pages[0]!.sections[0]!.content.heading =
      "Unsaved canvas heading";

    const bundle = createSiteBuilderEditorBundle({
      document,
      organizationId: "a0000000-0000-4000-8000-000000000001",
      revision: 7,
      siteId: "a0000000-0000-4000-8000-000000000002",
      siteType: "agency",
    });

    expect(bundle.pagesByPath["/"]?.sections[0]?.content.heading).toBe(
      "Unsaved canvas heading"
    );
    expect(bundle.versionId).toBe("editor-revision-7");
    expect(bundle.contentHash).toBe("unsaved-editor-draft");
    expect(bundle.metadataManifest.sitemapPaths).toContain("/");
    expect(bundle.rendererManifest).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sectionType: "hero",
          definitionVersion: 1,
        }),
      ])
    );
    const html = renderToStaticMarkup(
      createElement(PublicSite, {
        basePath: "#",
        bundle,
        page: bundle.pagesByPath["/"]!,
      })
    );
    expect(html).toContain("data-site-section-id=");
    expect(html).toContain("Unsaved canvas heading");
    expect(html).toContain("@container compiled-site");
    expect(html).toContain("@3xl:flex-row");
  });

  it("keeps hidden pages editable but excludes them from sitemap metadata", () => {
    const document = materializeSitePreset(
      sitePresets.distributor_general,
      { organizationName: "Preview Distributor" }
    );
    const hiddenPage = document.pages.find(
      ({ pageType }) => pageType === "benefits"
    )!;
    hiddenPage.enabled = false;

    const bundle = createSiteBuilderEditorBundle({
      document,
      organizationId: "d0000000-0000-4000-8000-000000000001",
      revision: 2,
      siteId: "d0000000-0000-4000-8000-000000000002",
      siteType: "distributor",
    });

    expect(bundle.pagesByPath[hiddenPage.path]?.id).toBe(hiddenPage.id);
    expect(bundle.metadataManifest.sitemapPaths).not.toContain(
      hiddenPage.path
    );
  });

  it("renders the shared card and phone previews from compiled program presentation", () => {
    const document = materializeSitePreset(
      sitePresets.distributor_church,
      { organizationName: "Hope Church" }
    );
    const bundle = createSiteBuilderEditorBundle({
      document,
      organizationId: "d0000000-0000-4000-8000-000000000010",
      revision: 1,
      siteId: "d0000000-0000-4000-8000-000000000011",
      siteType: "distributor",
    });
    bundle.programPresentation = {
      brand: {
        sourceVersionId: "d0000000-0000-4000-8000-000000000012",
        document: {
          displayName: "Hope Church",
          colors: {
            primary: "#064E3B",
            accent: "#F59E0B",
            background: "#FFFFFF",
          },
        },
      },
      cardProduct: {
        sourceVersionId: "d0000000-0000-4000-8000-000000000013",
        document: {
          name: "Hope Community Card",
          networkLabel: "Hope Gives",
          providerStyling: {
            gradientStart: "#064E3B",
            gradientEnd: "#10B981",
          },
          presentation: { lastFour: "4242" },
        },
      },
      appComposition: {
        sourceVersionId: "d0000000-0000-4000-8000-000000000014",
        document: { homeTitle: "Welcome to Hope" },
      },
    };

    const html = renderToStaticMarkup(
      createElement(PublicSite, {
        basePath: "#",
        bundle,
        page: bundle.pagesByPath["/"]!,
      })
    );
    expect(html).toContain("Hope Gives");
    expect(html).toContain("4242");
    expect(html).toContain("Your Hope Church Rewards");
    expect(html).toContain("Apps");
    expect(html).toContain("card and member app preview");
  });
});
