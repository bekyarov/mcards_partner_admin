import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { removePlatformAdminFeatureBanner } from '@/modules/integrations-mcards';

const bodySchema = z.object({ versionId: z.uuid() }).strict();
const featureKeyPattern = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/;

export const DELETE = apiHandler(async (request, context) => {
  assertSameOrigin(request);
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { connectionId, featureKey, bannerImageId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(connectionId).success
    || !z.uuid().safeParse(bannerImageId).success
    || !z.uuid().safeParse(idempotencyKey).success
    || !featureKeyPattern.test(featureKey)
  ) {
    throw new ApiError(
      'invalid_request',
      'Feature, banner, and idempotency identities are invalid',
      400
    );
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await removePlatformAdminFeatureBanner(db, {
      userId: session.user.id,
      connectionId,
      featureKey,
      bannerImageId,
      versionId: parsed.data.versionId,
      idempotencyKey: idempotencyKey!,
      requestId: requestIdFor(request),
    }),
    { status: 202, headers: { 'cache-control': 'no-store' } }
  );
});

function assertSameOrigin(request: Request & { nextUrl: URL }) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
}
