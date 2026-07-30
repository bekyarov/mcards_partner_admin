import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PublicSite } from '@/components/sites/public-site';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createPublicSiteBindingResolver,
  getSiteModerationSubmissionPreview,
} from '@/modules/sites';

export const metadata: Metadata = {
  robots: { index: false, follow: false, noarchive: true },
};

const querySchema = z.object({
  organizationId: z.uuid(),
  page: z.string().startsWith('/').max(240).default('/'),
});

export default async function SiteModerationPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ siteId: string; submissionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (!session) notFound();
  const { siteId, submissionId } = await params;
  const query = await searchParams;
  const parsed = querySchema.safeParse({
    organizationId: query.organizationId,
    page: query.page ?? '/',
  });
  if (
    !z.uuid().safeParse(siteId).success ||
    !z.uuid().safeParse(submissionId).success ||
    !parsed.success
  ) {
    notFound();
  }
  const preview = await getSiteModerationSubmissionPreview(db, {
    userId: session.user.id,
    distributorOrganizationId: parsed.data.organizationId,
    siteId,
    submissionId,
    bindingResolver: createPublicSiteBindingResolver(),
    requestId: crypto.randomUUID(),
  }).catch(() => null);
  const page =
    preview?.bundle.pagesByPath[parsed.data.page] ??
    preview?.bundle.pagesByPath['/'];
  if (!preview || !page) notFound();

  return (
    <div data-moderation-preview-submission={submissionId}>
      <div className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-950">
        <span className="font-semibold">
          Submitted revision {preview.submission.sourceDraftRevision} preview
        </span>
        <span>
          Private Agency review · {preview.submission.status.replaceAll('_', ' ')}
        </span>
      </div>
      <PublicSite bundle={preview.bundle} page={page} basePath="" />
    </div>
  );
}
