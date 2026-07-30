import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { scanPlatformAdminFeatureAsset } from '@/modules/integrations-mcards';

export const POST = apiHandler(async (request, context) => {
  assertSameOrigin(request);
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { connectionId, featureKey, assetId } = await context.params;
  if (
    !z.uuid().safeParse(connectionId).success
    || !z.uuid().safeParse(assetId).success
    || !/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(featureKey)
  ) {
    throw new ApiError('invalid_request', 'Feature asset route is invalid', 400);
  }
  return NextResponse.json(
    await scanPlatformAdminFeatureAsset(db, {
      userId: session.user.id,
      connectionId,
      featureKey,
      assetId,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});

function assertSameOrigin(request: Request & { nextUrl: URL }) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
}
