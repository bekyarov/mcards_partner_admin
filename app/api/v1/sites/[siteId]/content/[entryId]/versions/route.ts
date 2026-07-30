import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createSiteContentEntryVersion,
  siteTypes,
} from '@/modules/sites';

const bodySchema = z
  .object({
    organizationId: z.uuid(),
    siteType: z.enum(siteTypes),
    expectedCurrentVersionId: z.uuid(),
    value: z.unknown(),
  })
  .strict();

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId, entryId } = await context.params;
  const parsed = bodySchema.safeParse(
    await request.json().catch(() => null)
  );
  if (
    !z.uuid().safeParse(siteId).success ||
    !z.uuid().safeParse(entryId).success ||
    !parsed.success
  ) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Content request is invalid', 400);
  }
  const version = await createSiteContentEntryVersion(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    siteId,
    entryId,
    expectedCurrentVersionId: parsed.data.expectedCurrentVersionId,
    value: parsed.data.value,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(version, {
    status: 201,
    headers: { 'cache-control': 'no-store' },
  });
});
