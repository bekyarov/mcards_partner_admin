import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { scanConfigurationAsset } from '@/modules/integrations-mcards';

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { distributorId, assetId } = await context.params;
  if (
    !z.uuid().safeParse(distributorId).success
    || !z.uuid().safeParse(assetId).success
  ) {
    throw new ApiError('invalid_request', 'Asset route is invalid', 400);
  }
  return NextResponse.json(
    await scanConfigurationAsset(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      assetId,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});
