import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { changeSiteAvailability, siteTypes } from '@/modules/sites';

const bodySchema = z
  .object({
    organizationId: z.uuid(),
    siteType: z.enum(siteTypes),
    action: z.enum(['suspend', 'restore']),
    reason: z.string().trim().min(1).max(2_000),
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
  const parsed = bodySchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!z.uuid().safeParse(siteId).success || !parsed.success) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Site request is invalid', 400);
  }
  return NextResponse.json(
    await changeSiteAvailability(db, {
      userId: session.user.id,
      siteId,
      ownerOrganizationId: parsed.data.organizationId,
      siteType: parsed.data.siteType,
      action: parsed.data.action,
      reason: parsed.data.reason,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});
