import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import {
  createSupabaseSiteAssetStorage,
  resolveSiteThumbnailCaptureAsset,
  verifySiteThumbnailCaptureAuthorization,
} from '@/modules/sites';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: {
    params: Promise<{ versionId: string; assetId: string }>;
  }
) {
  const { versionId, assetId } = await context.params;
  const url = new URL(request.url);
  const organizationId = url.searchParams.get('organizationId') ?? '';
  const expires = Number(url.searchParams.get('expires'));
  const signature = url.searchParams.get('signature') ?? '';
  if (
    !z.uuid().safeParse(versionId).success ||
    !z.uuid().safeParse(assetId).success ||
    !z.uuid().safeParse(organizationId).success ||
    !verifySiteThumbnailCaptureAuthorization({
      organizationId,
      versionId,
      expires,
      signature,
    })
  ) {
    return new NextResponse(null, { status: 404 });
  }
  let location: string | null = null;
  try {
    location = await resolveSiteThumbnailCaptureAsset(
      db,
      { organizationId, versionId, assetId },
      createSupabaseSiteAssetStorage()
    );
  } catch {
    return new NextResponse(null, { status: 503 });
  }
  if (!location) return new NextResponse(null, { status: 404 });
  return NextResponse.redirect(location, {
    status: 307,
    headers: { 'cache-control': 'private, no-store' },
  });
}
