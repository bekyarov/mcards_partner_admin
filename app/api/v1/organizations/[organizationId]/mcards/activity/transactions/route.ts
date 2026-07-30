import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { searchAgencyActivityTransactions } from '@/modules/integrations-mcards';

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(100),
});

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { organizationId } = await context.params;
  if (!z.uuid().safeParse(organizationId).success) {
    throw new ApiError('invalid_request', 'Organization ID is invalid', 400);
  }
  const parsed = querySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams)
  );
  if (!parsed.success) throw ApiError.validation(parsed.error);

  return NextResponse.json(
    await searchAgencyActivityTransactions(db, {
      userId: session.user.id,
      partnerOrganizationId: organizationId,
      requestId: requestIdFor(request),
      ...parsed.data,
    }),
    { headers: { 'cache-control': 'private, no-store' } }
  );
});
