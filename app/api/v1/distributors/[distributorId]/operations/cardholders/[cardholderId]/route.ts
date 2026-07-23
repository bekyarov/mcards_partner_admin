import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadMappedCardholder } from '@/modules/integrations-mcards';

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw new Error('Unauthorized');
  const { distributorId, cardholderId } = await context.params;
  if (
    !z.uuid().safeParse(distributorId).success ||
    !z.uuid().safeParse(cardholderId).success
  ) {
    throw new ApiError('invalid_request', 'Resource ID is invalid', 400);
  }
  return NextResponse.json(
    await loadMappedCardholder(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      cardholderId,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'private, no-store' } }
  );
});
