import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { getSite, siteTypes } from '@/modules/sites';

const scopeSchema = z.object({
  organizationId: z.uuid(),
  siteType: z.enum(siteTypes),
});

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId } = await context.params;
  const parsedScope = scopeSchema.safeParse({
    organizationId: request.nextUrl.searchParams.get('organizationId'),
    siteType: request.nextUrl.searchParams.get('siteType'),
  });
  if (!z.uuid().safeParse(siteId).success || !parsedScope.success) {
    throw new ApiError('invalid_request', 'Site route is invalid', 400);
  }
  return NextResponse.json(
    await getSite(db, {
      userId: session.user.id,
      siteId,
      ownerOrganizationId: parsedScope.data.organizationId,
      siteType: parsedScope.data.siteType,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});
