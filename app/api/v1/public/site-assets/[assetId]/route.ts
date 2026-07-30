import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler } from '@/lib/api/handler';
import { db } from '@/lib/db';
import { resolvePublishedSiteAsset } from '@/modules/sites/application/assets';
import { createSupabaseSiteAssetStorage } from '@/modules/sites/infrastructure/storage/supabase';

export const GET = apiHandler(async (_request, context) => {
  const { assetId } = await context.params;
  if (!z.uuid().safeParse(assetId).success) {
    throw ApiError.notFound();
  }
  const asset = await resolvePublishedSiteAsset(
    db,
    createSupabaseSiteAssetStorage(),
    assetId
  );
  const body = new ArrayBuffer(asset.bytes.byteLength);
  new Uint8Array(body).set(asset.bytes);
  const response = new NextResponse(body, {
    headers: {
      'content-type': 'image/webp',
      'content-length': String(asset.bytes.byteLength),
    },
  });
  response.headers.set(
    'cache-control',
    'public, max-age=31536000, immutable'
  );
  response.headers.set('referrer-policy', 'no-referrer');
  response.headers.set('x-content-type-options', 'nosniff');
  response.headers.set('x-site-asset-checksum', asset.checksum);
  return response;
});
