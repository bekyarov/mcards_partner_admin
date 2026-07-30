import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { cancelSiteModerationSubmission } from '@/modules/sites';

const bodySchema = z
  .object({
    organizationId: z.uuid(),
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
  const parsed = bodySchema.safeParse(
    await request.json().catch(() => null)
  );
  if (
    !z.uuid().safeParse(siteId).success ||
    !z.uuid().safeParse(submissionId).success ||
    !parsed.success
  ) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError(
      'invalid_request',
      'Site review cancellation is invalid',
      400
    );
  }
  return NextResponse.json(
    await cancelSiteModerationSubmission(db, {
      userId: session.user.id,
      ownerOrganizationId: parsed.data.organizationId,
      siteId,
      submissionId,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});
