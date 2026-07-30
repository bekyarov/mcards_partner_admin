import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createSiteContentEntry,
  listSiteContentEntries,
  siteContentEntryTypes,
  siteTypes,
} from '@/modules/sites';

const scopeSchema = z.object({
  organizationId: z.uuid(),
  siteType: z.enum(siteTypes),
});
const createSchema = scopeSchema
  .extend({
    entryType: z.enum(siteContentEntryTypes),
    name: z.string().trim().min(1).max(160),
    value: z.unknown(),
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
    throw new ApiError('invalid_request', 'Content request is invalid', 400);
  }
  const items = await listSiteContentEntries(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    siteId,
    includeArchived:
      request.nextUrl.searchParams.get('includeArchived') === 'true',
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
    throw new ApiError('invalid_request', 'Content request is invalid', 400);
  }
  const entry = await createSiteContentEntry(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    siteId,
    entryType: parsed.data.entryType,
    name: parsed.data.name,
    value: parsed.data.value,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(entry, {
    status: 201,
    headers: { 'cache-control': 'no-store' },
  });
});
