import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { getSiteContentEntry, siteTypes } from '@/modules/sites';

const scopeSchema = z.object({
  organizationId: z.uuid(),
  siteType: z.enum(siteTypes),
});

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId, entryId } = await context.params;
  const parsed = scopeSchema.safeParse({
    organizationId: request.nextUrl.searchParams.get('organizationId'),
    siteType: request.nextUrl.searchParams.get('siteType'),
  });
  if (
    !z.uuid().safeParse(siteId).success ||
    !z.uuid().safeParse(entryId).success ||
    !parsed.success
  ) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Content request is invalid', 400);
  }
  return NextResponse.json(
    await getSiteContentEntry(db, {
      userId: session.user.id,
      ownerOrganizationId: parsed.data.organizationId,
      siteType: parsed.data.siteType,
      siteId,
      entryId,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});
