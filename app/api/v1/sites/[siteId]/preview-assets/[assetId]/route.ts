import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createSupabaseSiteAssetStorage,
  resolveSitePreviewAsset,
  siteTypes,
} from '@/modules/sites';

const scopeSchema = z.object({
  organizationId: z.uuid(),
  siteType: z.enum(siteTypes),
  grantId: z.uuid(),
});

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.notFound();
  const { siteId, assetId } = await context.params;
  const parsed = scopeSchema.safeParse({
    organizationId: request.nextUrl.searchParams.get('organizationId'),
    siteType: request.nextUrl.searchParams.get('siteType'),
    grantId: request.nextUrl.searchParams.get('grantId'),
  });
  const token = request.cookies.get('site_preview_token')?.value;
  if (
    !z.uuid().safeParse(siteId).success ||
    !z.uuid().safeParse(assetId).success ||
    !z.string().min(32).max(200).safeParse(token).success ||
    !parsed.success
  ) {
    throw ApiError.notFound();
  }
  const asset = await resolveSitePreviewAsset(
    db,
    createSupabaseSiteAssetStorage(),
    {
      userId: session.user.id,
      ownerOrganizationId: parsed.data.organizationId,
      siteType: parsed.data.siteType,
      siteId,
      grantId: parsed.data.grantId,
      assetId,
      token: token!,
      requestId: requestIdFor(request),
    }
  );
  const response = NextResponse.redirect(asset.location, 307);
  response.headers.set('cache-control', 'private, no-store');
  response.headers.set('referrer-policy', 'no-referrer');
  response.headers.set('x-content-type-options', 'nosniff');
  return response;
});
