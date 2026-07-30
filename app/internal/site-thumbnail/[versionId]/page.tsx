import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PublicSite } from '@/components/sites/public-site';
import { db } from '@/lib/db';
import {
  resolveSiteThumbnailCapture,
  siteThumbnailCaptureQuery,
  verifySiteThumbnailCaptureAuthorization,
} from '@/modules/sites';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function SiteThumbnailCapturePage({
  params,
  searchParams,
}: {
  params: Promise<{ versionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { versionId } = await params;
  const query = await searchParams;
  const organizationId =
    typeof query.organizationId === 'string' ? query.organizationId : '';
  const expires =
    typeof query.expires === 'string' ? Number(query.expires) : Number.NaN;
  const signature =
    typeof query.signature === 'string' ? query.signature : '';
  const authorization = {
    organizationId,
    versionId,
    expires,
    signature,
  };
  if (!verifySiteThumbnailCaptureAuthorization(authorization)) notFound();
  const capture = await resolveSiteThumbnailCapture(db, {
    organizationId,
    versionId,
  });
  if (!capture) notFound();
  const assetQuery = siteThumbnailCaptureQuery(authorization);

  return (
    <div data-site-thumbnail-version={versionId}>
      <PublicSite
        assetBasePath={`/api/internal/site-thumbnails/${versionId}/assets`}
        assetUrlSuffix={`?${assetQuery}`}
        basePath="#"
        bundle={capture.bundle}
        page={capture.page}
      />
    </div>
  );
}
