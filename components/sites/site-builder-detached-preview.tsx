'use client';

import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { PublicSite } from '@/components/sites/public-site';
import { createSiteBuilderEditorBundle } from '@/components/sites/site-builder-editor-bundle';
import {
  siteBuilderPreviewChannelName,
  type SiteBuilderPreviewMessage,
  type SiteBuilderPreviewSnapshot,
} from '@/components/sites/site-builder-preview-channel';

export function SiteBuilderDetachedPreview({
  previewId,
}: {
  previewId: string;
}) {
  const [snapshot, setSnapshot] =
    useState<SiteBuilderPreviewSnapshot | null>(null);
  const [activePageId, setActivePageId] = useState<string | null>(null);

  useEffect(() => {
    const channel = new BroadcastChannel(
      siteBuilderPreviewChannelName(previewId)
    );
    const receiveSnapshot = (
      event: MessageEvent<SiteBuilderPreviewMessage>
    ) => {
      if (event.data?.type !== 'snapshot') return;
      const nextSnapshot = event.data.snapshot;
      setSnapshot(nextSnapshot);
      setActivePageId((current) => {
        const pages = nextSnapshot.document.pages;
        return current && pages.some(({ id }) => id === current)
          ? current
          : nextSnapshot.selectedPageId;
      });
    };
    channel.addEventListener('message', receiveSnapshot);
    channel.postMessage({ type: 'ready' } satisfies SiteBuilderPreviewMessage);
    return () => channel.close();
  }, [previewId]);

  const bundle = useMemo(
    () =>
      snapshot
        ? createSiteBuilderEditorBundle({
            document: snapshot.document,
            organizationId: snapshot.organizationId,
            programPresentation: snapshot.programPresentation,
            revision: snapshot.revision,
            siteId: snapshot.siteId,
            siteType: snapshot.siteType,
          })
        : null,
    [snapshot]
  );
  const page = bundle
    ? Object.values(bundle.pagesByPath).find(
        (candidate) => candidate.id === activePageId
      ) ?? Object.values(bundle.pagesByPath)[0]
    : null;

  if (!snapshot || !bundle || !page) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-6 text-slate-950">
        <section className="w-full max-w-[420px] rounded-[18px] border border-slate-200 bg-white p-7 text-center shadow-[0_18px_48px_rgba(15,23,42,0.08)]">
          <div
            aria-hidden="true"
            className="mx-auto mb-[18px] size-[30px] animate-spin rounded-full border-[3px] border-slate-200 border-t-slate-950 motion-reduce:animate-none"
          />
          <h1 className="text-xl font-semibold leading-tight">
            Connecting to the builder
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-500">
            Keep the builder tab open to receive the live draft.
          </p>
        </section>
      </main>
    );
  }

  return (
    <div
      onClickCapture={(event: MouseEvent<HTMLDivElement>) => {
        const target = event.target as HTMLElement;
        const pageLink = target.closest<HTMLElement>('[data-site-page-id]');
        if (!pageLink?.dataset.sitePageId) return;
        event.preventDefault();
        setActivePageId(pageLink.dataset.sitePageId);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
    >
      <div className="sticky top-0 z-[60] flex items-center justify-between gap-3 border-b border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-950">
        <span className="font-semibold">Live draft preview</span>
        <span>Updates automatically from the builder</span>
      </div>
      <PublicSite bundle={bundle} page={page} basePath="#" />
    </div>
  );
}
