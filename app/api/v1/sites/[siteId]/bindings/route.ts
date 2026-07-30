import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  listSiteBindingSources,
  sectionTypeKeys,
  siteTypes,
} from '@/modules/sites';

const scopeSchema = z.object({
  organizationId: z.uuid(),
  siteType: z.enum(siteTypes),
  sectionType: z.enum(sectionTypeKeys).optional(),
});

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId } = await context.params;
  const parsed = scopeSchema.safeParse({
    organizationId: request.nextUrl.searchParams.get('organizationId'),
    siteType: request.nextUrl.searchParams.get('siteType'),
    sectionType:
      request.nextUrl.searchParams.get('sectionType') ?? undefined,
  });
  if (!z.uuid().safeParse(siteId).success || !parsed.success) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Binding request is invalid', 400);
  }
  const items = await listSiteBindingSources(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    siteId,
    sectionType: parsed.data.sectionType,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(
    { items },
    { headers: { 'cache-control': 'no-store' } }
  );
});
