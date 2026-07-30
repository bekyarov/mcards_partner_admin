"use client";

import { useMemo, type MouseEvent } from "react";
import { PublicSite } from "@/components/sites/public-site";
import { createSiteBuilderEditorBundle } from "@/components/sites/site-builder-editor-bundle";
import type { CompiledProgramPresentation } from "@/modules/sites/domain/compiler";
import type {
  SiteDocument,
  SiteType,
} from "@/modules/sites/domain/site-document";

export function SiteBuilderLivePreview({
  document,
  organizationId,
  revision,
  selectedPageId,
  selectedSectionId,
  siteId,
  siteType,
  onSelectPage,
  onSelectSection,
  programPresentation,
}: {
  document: SiteDocument;
  organizationId: string;
  revision: number;
  selectedPageId: string;
  selectedSectionId: string | null;
  siteId: string;
  siteType: SiteType;
  onSelectPage: (pageId: string) => void;
  onSelectSection: (sectionId: string) => void;
  programPresentation?: CompiledProgramPresentation;
}) {
  const bundle = useMemo(
    () =>
      createSiteBuilderEditorBundle({
        document,
        organizationId,
        revision,
        siteId,
        siteType,
        programPresentation,
      }),
    [
      document,
      organizationId,
      programPresentation,
      revision,
      siteId,
      siteType,
    ]
  );
  const page =
    Object.values(bundle.pagesByPath).find(
      (candidate) => candidate.id === selectedPageId
    ) ?? Object.values(bundle.pagesByPath)[0];

  if (!page) {
    return (
      <div className="grid min-h-[520px] place-items-center bg-white p-8 text-center">
        <div>
          <p className="font-semibold">This site has no pages yet.</p>
          <p className="mt-1 text-sm text-zinc-500">
            Add a page from the inspector to start designing.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="site-builder-live-preview"
      onClickCapture={(event: MouseEvent<HTMLDivElement>) => {
        const target = event.target as HTMLElement;
        const section = target.closest<HTMLElement>("[data-site-section-id]");
        const pageLink = target.closest<HTMLElement>("[data-site-page-id]");
        if (section?.dataset.siteSectionId) {
          onSelectSection(section.dataset.siteSectionId);
        }
        if (pageLink?.dataset.sitePageId) {
          onSelectPage(pageLink.dataset.sitePageId);
        }
        if (target.closest("a,button,form")) {
          event.preventDefault();
        }
      }}
    >
      <style>{`
        .site-builder-live-preview [data-site-section-id] {
          cursor: pointer;
          outline-offset: -3px;
          position: relative;
          transition: outline-color 120ms ease, box-shadow 120ms ease;
        }
        .site-builder-live-preview [data-site-section-id]:hover {
          outline: 2px solid rgb(147 197 253);
        }
        ${
          selectedSectionId
            ? `.site-builder-live-preview [data-site-section-id="${selectedSectionId}"] {
                z-index: 10;
                outline: 3px solid rgb(37 99 235);
              }
              .site-builder-live-preview [data-site-section-id="${selectedSectionId}"]::before {
                content: attr(data-section-type);
                position: absolute;
                z-index: 20;
                top: 0.75rem;
                left: 0.75rem;
                border-radius: 0.375rem;
                background: rgb(37 99 235);
                color: white;
                padding: 0.25rem 0.5rem;
                font: 600 11px/1.25 Geist, sans-serif;
                letter-spacing: 0.04em;
                text-transform: uppercase;
                box-shadow: 0 2px 6px rgb(0 0 0 / 20%);
              }`
            : ""
        }
      `}</style>
      <PublicSite bundle={bundle} page={page} basePath="#" />
    </div>
  );
}
