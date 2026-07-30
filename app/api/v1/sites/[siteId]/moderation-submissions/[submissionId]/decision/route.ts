import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createPublicSiteBindingResolver,
  decideSiteModerationSubmission,
} from '@/modules/sites';

const bodySchema = z
  .object({
    distributorOrganizationId: z.uuid(),
    decision: z.enum(['approve', 'request_changes']),
    reason: z.string().trim().max(2_000).optional(),
  })
  .strict();

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId, submissionId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (
    !z.uuid().safeParse(siteId).success ||
    !z.uuid().safeParse(submissionId).success ||
    !z.uuid().safeParse(idempotencyKey).success ||
    !parsed.success
  ) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError(
      'invalid_request',
      'Valid review and idempotency identities are required',
      400
    );
  }
  const result = await decideSiteModerationSubmission(db, {
    userId: session.user.id,
    distributorOrganizationId:
      parsed.data.distributorOrganizationId,
    siteId,
    submissionId,
    decision: parsed.data.decision,
    reason: parsed.data.reason,
    idempotencyKey: idempotencyKey!,
    bindingResolver: createPublicSiteBindingResolver(),
    requestId: requestIdFor(request),
  });
  return NextResponse.json(result, {
    status: 'version' in result ? 201 : 200,
    headers: { 'cache-control': 'no-store' },
  });
});
