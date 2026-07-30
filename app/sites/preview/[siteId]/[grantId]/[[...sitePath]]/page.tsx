import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PublicSite } from '@/components/sites/public-site';
import { requireSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { createPublicSiteBindingResolver } from '@/modules/sites/application/binding-resolver';
import {
  sitePreviewBasePath,
  sitePreviewDocumentPath,
  sitePreviewPageCookieNames,
} from '@/modules/sites/application/preview-cookie';
import { resolveSitePreviewGrant } from '@/modules/sites/application/preview';
import { siteTypes } from '@/modules/sites/domain/site-document';

export const metadata: Metadata = {
  robots: { index: false, follow: false, noarchive: true },
};

const scopeSchema = z.object({
  organizationId: z.uuid(),
  siteType: z.enum(siteTypes),
});

export default async function ExactSitePreviewPage({
  params,
}: {
  params: Promise<{
    siteId: string;
    grantId: string;
    sitePath?: string[];
  }>;
}) {
  const session = await requireSession();
  const { siteId, grantId, sitePath } = await params;
  const cookieStore = await cookies();
  const previewCookies = sitePreviewPageCookieNames(grantId);
  const token = cookieStore.get(previewCookies.token)?.value;
  const scope = scopeSchema.safeParse({
    organizationId: cookieStore.get(previewCookies.organizationId)?.value,
    siteType: cookieStore.get(previewCookies.siteType)?.value,
  });
  if (
    !z.uuid().safeParse(siteId).success ||
    !z.uuid().safeParse(grantId).success ||
    !z.string().min(32).max(200).safeParse(token).success ||
    !scope.success
  ) {
    notFound();
  }
  const preview = await resolveSitePreviewGrant(db, {
    userId: session.user.id,
    ownerOrganizationId: scope.data.organizationId,
    siteType: scope.data.siteType,
    siteId,
    grantId,
    token: token!,
    bindingResolver: createPublicSiteBindingResolver(),
    requestId: crypto.randomUUID(),
  }).catch(() => null);
  const pagePath = sitePreviewDocumentPath(sitePath);
  const page = preview?.bundle.pagesByPath[pagePath];
  if (!preview || !page) notFound();

  const basePath = sitePreviewBasePath(siteId, grantId);
  return (
    <div data-exact-preview-revision={preview.grant.draftRevision}>
      <div className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-950">
        <span className="font-semibold">
          Exact revision {preview.grant.draftRevision} preview
        </span>
        <span>
          Private · noindex · expires{' '}
          {new Date(preview.grant.expiresAt).toLocaleString()}
        </span>
      </div>
      <PublicSite
        bundle={preview.bundle}
        page={page}
        basePath={basePath}
        assetBasePath={`/api/v1/sites/${siteId}/preview-assets`}
        assetUrlSuffix={`?organizationId=${encodeURIComponent(
          scope.data.organizationId
        )}&siteType=${scope.data.siteType}&grantId=${grantId}`}
      />
    </div>
  );
}
