import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  loadPlatformAdminFeatureControl,
  savePlatformAdminFeatureDraft,
} from '@/modules/integrations-mcards';

const featureKey = z.string().regex(
  /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/
);
const bodySchema = z
  .object({
    expectedRevision: z.number().int().min(1).nullable(),
    document: z.unknown(),
  })
  .strict();

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const params = await context.params;
  if (
    !z.uuid().safeParse(params.connectionId).success
    || !featureKey.safeParse(params.featureKey).success
  ) {
    throw new ApiError('invalid_request', 'Feature route is invalid', 400);
  }
  return NextResponse.json(
    await loadPlatformAdminFeatureControl(db, {
      userId: session.user.id,
      connectionId: params.connectionId,
      featureKey: params.featureKey,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'private, no-store' } }
  );
});

export const PATCH = apiHandler(async (request, context) => {
  assertSameOrigin(request);
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const params = await context.params;
  if (
    !z.uuid().safeParse(params.connectionId).success
    || !featureKey.safeParse(params.featureKey).success
  ) {
    throw new ApiError('invalid_request', 'Feature route is invalid', 400);
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await savePlatformAdminFeatureDraft(db, {
      userId: session.user.id,
      connectionId: params.connectionId,
      featureKey: params.featureKey,
      requestId: requestIdFor(request),
      ...parsed.data,
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});

function assertSameOrigin(request: Request & { nextUrl: URL }) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
}
