import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  addSiteDomain,
  createVercelSiteDomainProvider,
  listSiteDomains,
  siteTypes,
} from '@/modules/sites';

const scopeSchema = z.object({
  organizationId: z.uuid(),
  siteType: z.enum(siteTypes),
});
const addSchema = scopeSchema
  .extend({ hostname: z.string().trim().min(3).max(253) })
  .strict();

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId } = await context.params;
  const parsed = scopeSchema.safeParse({
    organizationId: request.nextUrl.searchParams.get('organizationId'),
    siteType: request.nextUrl.searchParams.get('siteType'),
  });
  if (!z.uuid().safeParse(siteId).success || !parsed.success) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Domain request is invalid', 400);
  }
  return NextResponse.json(
    {
      items: await listSiteDomains(db, {
        userId: session.user.id,
        ownerOrganizationId: parsed.data.organizationId,
        siteType: parsed.data.siteType,
        siteId,
        requestId: requestIdFor(request),
      }),
    },
    { headers: { 'cache-control': 'no-store' } }
  );
});

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId } = await context.params;
  const parsed = addSchema.safeParse(await request.json().catch(() => null));
  if (!z.uuid().safeParse(siteId).success || !parsed.success) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Domain request is invalid', 400);
  }
  const domain = await addSiteDomain(
    db,
    createVercelSiteDomainProvider(),
    {
      userId: session.user.id,
      ownerOrganizationId: parsed.data.organizationId,
      siteType: parsed.data.siteType,
      siteId,
      hostname: parsed.data.hostname,
      requestId: requestIdFor(request),
    }
  );
  return NextResponse.json(domain, {
    status: 201,
    headers: { 'cache-control': 'no-store' },
  });
});
