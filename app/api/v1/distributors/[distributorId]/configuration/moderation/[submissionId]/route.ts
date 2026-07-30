import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { decideConfigurationModeration } from '@/modules/program-config';

const bodySchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reason: z.string().trim().min(8).max(2_000),
}).strict();

export const PATCH = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { distributorId, submissionId } = await context.params;
  if (
    !z.uuid().safeParse(distributorId).success
    || !z.uuid().safeParse(submissionId).success
  ) {
    throw new ApiError('invalid_request', 'Moderation route is invalid', 400);
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await decideConfigurationModeration(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      submissionId,
      ...parsed.data,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});
