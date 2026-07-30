import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { createSitePreviewGrant, siteTypes } from '@/modules/sites';

const bodySchema = z
  .object({
    organizationId: z.uuid(),
    siteType: z.enum(siteTypes),
    expectedDraftRevision: z.number().int().positive(),
    lifetimeMinutes: z.number().int().min(5).max(60).optional(),
  })
  .strict();

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId } = await context.params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!z.uuid().safeParse(siteId).success || !parsed.success) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Site ID is invalid', 400);
  }
  const grant = await createSitePreviewGrant(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    siteId,
    expectedDraftRevision: parsed.data.expectedDraftRevision,
    lifetimeMinutes: parsed.data.lifetimeMinutes,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(grant, {
    status: 201,
    headers: {
      'cache-control': 'no-store',
      pragma: 'no-cache',
    },
  });
});
