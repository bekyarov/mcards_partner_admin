import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadMappedCardTransaction } from '@/modules/integrations-mcards';

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw new Error('Unauthorized');
  const { distributorId, issuedCardId, transactionId } = await context.params;
  if (
    [distributorId, issuedCardId, transactionId].some(
      (id) => !z.uuid().safeParse(id).success
    )
  ) {
    throw new ApiError('invalid_request', 'Resource ID is invalid', 400);
  }
  return NextResponse.json(
    await loadMappedCardTransaction(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      issuedCardId,
      transactionId,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'private, no-store' } }
  );
});
