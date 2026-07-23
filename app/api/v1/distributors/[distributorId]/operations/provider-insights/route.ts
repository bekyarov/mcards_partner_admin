import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadMappedProviderInsights } from '@/modules/integrations-mcards';

const querySchema = z.object({
  section: z.enum(['dashboard', 'program', 'cardholder', 'catalogs']),
  programId: z.uuid().optional(),
  cardholderId: z.uuid().optional(),
  featureId: z.uuid().optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { distributorId } = await context.params;
  if (!z.uuid().safeParse(distributorId).success) {
    throw new ApiError('invalid_request', 'Distributor ID is invalid', 400);
  }
  const parsed = querySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams)
  );
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await loadMappedProviderInsights(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      requestId: requestIdFor(request),
      ...parsed.data,
    }),
    { headers: { 'cache-control': 'private, no-store' } }
  );
});
