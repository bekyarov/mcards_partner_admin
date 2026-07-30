import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PublicSite } from '@/components/sites/public-site';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  getSiteVersion,
  siteTypes,
  type PublishedSiteBundle,
} from '@/modules/sites';

export const metadata: Metadata = {
  robots: { index: false, follow: false, noarchive: true },
};

const querySchema = z.object({
  organizationId: z.uuid(),
  siteType: z.enum(siteTypes),
  page: z.string().startsWith('/').max(240).default('/'),
});

export default async function SiteVersionPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ siteId: string; versionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (!session) notFound();
  const { siteId, versionId } = await params;
  const query = await searchParams;
  const parsed = querySchema.safeParse({
    organizationId: query.organizationId,
    siteType: query.siteType,
    page: query.page ?? '/',
  });
  if (
    !z.uuid().safeParse(siteId).success ||
    !z.uuid().safeParse(versionId).success ||
    !parsed.success
  ) {
    notFound();
  }
  const version = await getSiteVersion(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    siteId,
    versionId,
    requestId: crypto.randomUUID(),
  }).catch(() => null);
  if (!version) notFound();
  const bundle = version.bundle as PublishedSiteBundle;
  const page =
    bundle.pagesByPath[parsed.data.page] ?? bundle.pagesByPath['/'];
  if (!page) notFound();
  return (
    <>
      <div className="sticky top-0 z-50 bg-amber-100 px-4 py-2 text-center text-xs font-medium text-amber-950">
        Private immutable version {version.versionNumber} preview · not public
      </div>
      <PublicSite bundle={bundle} page={page} basePath="" />
    </>
  );
}
