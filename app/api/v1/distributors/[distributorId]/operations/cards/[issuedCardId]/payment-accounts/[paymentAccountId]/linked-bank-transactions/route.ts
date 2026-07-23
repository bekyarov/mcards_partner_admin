import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadMappedLinkedBankTransactions } from '@/modules/integrations-mcards';

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw new Error('Unauthorized');
  const { distributorId, issuedCardId, paymentAccountId } = await context.params;
  if (
    [distributorId, issuedCardId, paymentAccountId].some(
      (id) => !z.uuid().safeParse(id).success
    )
  ) {
    throw new ApiError('invalid_request', 'Resource ID is invalid', 400);
  }
  return NextResponse.json(
    await loadMappedLinkedBankTransactions(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      issuedCardId,
      paymentAccountId,
      requestId: requestIdFor(request),
      page: Number(request.nextUrl.searchParams.get('page') ?? 1),
      perPage: Number(request.nextUrl.searchParams.get('perPage') ?? 20),
    }),
    { headers: { 'cache-control': 'private, no-store' } }
  );
});
