import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadMappedIssuedCard } from '@/modules/integrations-mcards';

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw new Error('Unauthorized');
  const { distributorId, cardholderId, issuedCardId } = await context.params;
  if (
    [distributorId, cardholderId, issuedCardId].some(
      (value) => !z.uuid().safeParse(value).success
    )
  ) {
    throw new ApiError('invalid_request', 'Resource ID is invalid', 400);
  }
  return NextResponse.json(
    await loadMappedIssuedCard(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      cardholderId,
      issuedCardId,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'private, no-store' } }
  );
});
