import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { searchMappedCardholders } from '@/modules/integrations-mcards';

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(40),
  search: z.string().trim().max(120).optional(),
});

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw new Error('Unauthorized');
  const { distributorId } = await context.params;
  if (!z.uuid().safeParse(distributorId).success) {
    throw new ApiError('invalid_request', 'Distributor ID is invalid', 400);
  }
  const parsed = querySchema.safeParse({
    page: request.nextUrl.searchParams.get('page') ?? undefined,
    perPage: request.nextUrl.searchParams.get('perPage') ?? undefined,
    search: request.nextUrl.searchParams.get('search') ?? undefined,
  });
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await searchMappedCardholders(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      requestId: requestIdFor(request),
      ...parsed.data,
    }),
    { headers: { 'cache-control': 'private, no-store' } }
  );
});
