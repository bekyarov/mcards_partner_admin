import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { approvePlatformAdminFeatureDraft } from '@/modules/integrations-mcards';

const bodySchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    reason: z.string().trim().min(8).max(2_000),
    confirmed: z.literal(true),
  })
  .strict();

export const POST = apiHandler(async (request, context) => {
  assertSameOrigin(request);
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { connectionId, featureKey } = await context.params;
  if (
    !z.uuid().safeParse(connectionId).success
    || !/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(featureKey)
  ) {
    throw new ApiError('invalid_request', 'Feature route is invalid', 400);
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await approvePlatformAdminFeatureDraft(db, {
      userId: session.user.id,
      connectionId,
      featureKey,
      requestId: requestIdFor(request),
      ...parsed.data,
    }),
    { status: 201, headers: { 'cache-control': 'no-store' } }
  );
});

function assertSameOrigin(request: Request & { nextUrl: URL }) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
}
