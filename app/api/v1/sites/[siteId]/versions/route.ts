import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { listSiteVersions, siteTypes } from '@/modules/sites';

const scopeSchema = z.object({
  organizationId: z.uuid(),
  siteType: z.enum(siteTypes),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId } = await context.params;
  const parsed = scopeSchema.safeParse({
    organizationId: request.nextUrl.searchParams.get('organizationId'),
    siteType: request.nextUrl.searchParams.get('siteType'),
    limit: request.nextUrl.searchParams.get('limit') ?? undefined,
  });
  if (!z.uuid().safeParse(siteId).success || !parsed.success) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Site version route is invalid', 400);
  }
  const versions = await listSiteVersions(db, {
    userId: session.user.id,
    siteId,
    requestId: requestIdFor(request),
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    limit: parsed.data.limit,
  });
  return NextResponse.json(
    { items: versions },
    { headers: { 'cache-control': 'no-store' } }
  );
});
