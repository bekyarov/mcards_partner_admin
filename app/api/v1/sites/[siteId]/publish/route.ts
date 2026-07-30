import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createPublicSiteBindingResolver,
  publishSiteDraft,
  siteTypes,
} from '@/modules/sites';

const bodySchema = z
  .object({
    organizationId: z.uuid(),
    siteType: z.enum(siteTypes),
    expectedDraftRevision: z.number().int().positive(),
    reason: z.string().trim().min(1).max(2_000).optional(),
  })
  .strict();

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const idempotencyKey = request.headers.get('idempotency-key');
  const { siteId } = await context.params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (
    !z.uuid().safeParse(siteId).success ||
    !z.uuid().safeParse(idempotencyKey).success ||
    !parsed.success
  ) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError(
      'invalid_request',
      'A valid site and UUID idempotency key are required',
      400
    );
  }
  const result = await publishSiteDraft(db, {
    userId: session.user.id,
    siteId,
    idempotencyKey: idempotencyKey!,
    requestId: requestIdFor(request),
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    expectedDraftRevision: parsed.data.expectedDraftRevision,
    reason: parsed.data.reason,
    bindingResolver: createPublicSiteBindingResolver(),
  });
  return NextResponse.json(result, {
    status: result.replayed ? 200 : 201,
    headers: { 'cache-control': 'no-store' },
  });
});
