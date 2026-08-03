'use client';

import { useSyncExternalStore } from 'react';
import { SiteBuilderDetachedPreview } from '@/components/sites/site-builder-detached-preview';

const previewIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function subscribeToHashChange(onStoreChange: () => void) {
  window.addEventListener('hashchange', onStoreChange);
  return () => window.removeEventListener('hashchange', onStoreChange);
}

function previewIdFromHash() {
  return window.location.hash.slice(1);
}

export default function SiteBuilderDetachedPreviewPage() {
  const previewId = useSyncExternalStore(
    subscribeToHashChange,
    previewIdFromHash,
    () => ''
  );

  if (!previewId) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-6 text-slate-950">
        <div
          aria-label="Opening live preview"
          className="size-8 animate-spin rounded-full border-[3px] border-slate-200 border-t-slate-950 motion-reduce:animate-none"
        />
      </main>
    );
  }

  if (!previewIdPattern.test(previewId)) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-6 text-center text-slate-950">
        <div>
          <h1 className="text-xl font-semibold">Live preview unavailable</h1>
          <p className="mt-2 text-sm text-slate-500">
            Open Preview again from the Site Builder.
          </p>
        </div>
      </main>
    );
  }

  return <SiteBuilderDetachedPreview previewId={previewId} />;
}
