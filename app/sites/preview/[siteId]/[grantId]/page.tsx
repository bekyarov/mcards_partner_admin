import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PublicSite } from '@/components/sites/public-site';
import { requireSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createPublicSiteBindingResolver,
  resolveSitePreviewGrant,
  siteTypes,
} from '@/modules/sites';

export const metadata: Metadata = {
  robots: { index: false, follow: false, noarchive: true },
};

const querySchema = z.object({
  organizationId: z.uuid(),
  siteType: z.enum(siteTypes),
  page: z.string().startsWith('/').max(240).default('/'),
});

export default async function ExactSitePreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ siteId: string; grantId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession();
  const { siteId, grantId } = await params;
  const query = await searchParams;
  const parsed = querySchema.safeParse({
    organizationId: query.organizationId,
    siteType: query.siteType,
    page: query.page ?? '/',
  });
  const token = (await cookies()).get('site_preview_page_token')?.value;
  if (
    !z.uuid().safeParse(siteId).success ||
    !z.uuid().safeParse(grantId).success ||
    !z.string().min(32).max(200).safeParse(token).success ||
    !parsed.success
  ) {
    notFound();
  }
  const preview = await resolveSitePreviewGrant(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    siteId,
    grantId,
    token: token!,
    bindingResolver: createPublicSiteBindingResolver(),
    requestId: crypto.randomUUID(),
  }).catch(() => null);
  const page = preview?.bundle.pagesByPath[parsed.data.page];
  if (!preview || !page) notFound();
  return (
    <PublicSite
      bundle={preview.bundle}
      page={page}
      basePath=""
      assetBasePath={`/api/v1/sites/${siteId}/preview-assets`}
      assetUrlSuffix={`?organizationId=${encodeURIComponent(
        parsed.data.organizationId
      )}&siteType=${parsed.data.siteType}&grantId=${grantId}`}
    />
  );
}
