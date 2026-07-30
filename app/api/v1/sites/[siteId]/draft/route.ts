import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { getSite, saveSiteDraft, siteTypes } from '@/modules/sites';

const scopeSchema = z.object({
  organizationId: z.uuid(),
  siteType: z.enum(siteTypes),
});

const saveSchema = scopeSchema
  .extend({
    expectedRevision: z.number().int().positive(),
    document: z.unknown(),
  })
  .strict();

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId } = await context.params;
  const parsedScope = scopeSchema.safeParse({
    organizationId: request.nextUrl.searchParams.get('organizationId'),
    siteType: request.nextUrl.searchParams.get('siteType'),
  });
  if (!z.uuid().safeParse(siteId).success || !parsedScope.success) {
    throw new ApiError('invalid_request', 'Site draft route is invalid', 400);
  }
  const site = await getSite(db, {
    userId: session.user.id,
    siteId,
    ownerOrganizationId: parsedScope.data.organizationId,
    siteType: parsedScope.data.siteType,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(site.draft, {
    headers: { 'cache-control': 'no-store' },
  });
});

const saveDraft = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId } = await context.params;
  const parsed = saveSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!z.uuid().safeParse(siteId).success || !parsed.success) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Site ID is invalid', 400);
  }
  const site = await saveSiteDraft(db, {
    userId: session.user.id,
    siteId,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    expectedRevision: parsed.data.expectedRevision,
    document: parsed.data.document,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(site.draft, {
    headers: { 'cache-control': 'no-store' },
  });
});

export const PUT = saveDraft;
export const PATCH = saveDraft;
