import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { reconcileDistributorFeatureBundle } from '@/modules/integrations-mcards';

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { distributorId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(distributorId).success ||
    !z.uuid().safeParse(idempotencyKey).success
  ) {
    throw new ApiError(
      'invalid_request',
      'A valid Distributor ID and UUID idempotency key are required',
      400
    );
  }
  const result = await reconcileDistributorFeatureBundle(db, {
    userId: session.user.id,
    distributorOrganizationId: distributorId,
    idempotencyKey: idempotencyKey!,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(result, {
    status: 202,
    headers: { 'cache-control': 'no-store' },
  });
});
