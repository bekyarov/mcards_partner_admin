import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { scheduleDistributorTransactionSync } from '@/modules/operational-data';

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { distributorId } = await context.params;
  if (!z.uuid().safeParse(distributorId).success) {
    throw new ApiError('invalid_request', 'Distributor ID is invalid', 400);
  }
  const result = await scheduleDistributorTransactionSync(db, {
    userId: session.user.id,
    distributorOrganizationId: distributorId,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(result, {
    status: 202,
    headers: { 'cache-control': 'no-store' },
  });
});
