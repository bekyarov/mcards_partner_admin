import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createSiteAsset,
  listSiteAssets,
  siteTypes,
} from '@/modules/sites';

const scopeSchema = z.object({
  organizationId: z.uuid(),
  siteType: z.enum(siteTypes),
});

const createSchema = scopeSchema
  .extend({
    kind: z.enum(['image', 'logo', 'icon']),
    fileName: z.string().trim().min(1).max(240),
    mimeType: z.string().trim().min(1).max(160),
    byteSize: z.number().int().positive(),
    checksum: z.string().regex(/^[0-9a-f]{64}$/),
  })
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
    throw new ApiError('invalid_request', 'Asset request is invalid', 400);
  }
  const items = await listSiteAssets(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    siteId,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(
    { items },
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
  const parsed = createSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!z.uuid().safeParse(siteId).success || !parsed.success) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Asset request is invalid', 400);
  }
  const created = await createSiteAsset(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    siteId,
    kind: parsed.data.kind,
    fileName: parsed.data.fileName,
    mimeType: parsed.data.mimeType,
    byteSize: parsed.data.byteSize,
    checksum: parsed.data.checksum,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(created, {
    status: 201,
    headers: { 'cache-control': 'no-store' },
  });
});
