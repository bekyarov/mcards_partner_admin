import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  adminFeatureCreateSchema,
  createPlatformProviderFeature,
} from '@/modules/integrations-mcards';

export const POST = apiHandler(async (request, context) => {
  assertSameOrigin(request);
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { connectionId } = await context.params;
  if (!z.uuid().safeParse(connectionId).success) {
    throw new ApiError('invalid_request', 'Connection ID is invalid', 400);
  }
  const idempotencyKey = request.headers.get('idempotency-key');
  if (!z.uuid().safeParse(idempotencyKey).success) {
    throw new ApiError(
      'invalid_idempotency_key',
      'A UUID Idempotency-Key header is required',
      400
    );
  }
  const parsed = adminFeatureCreateSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) throw ApiError.validation(parsed.error);
  const result = await createPlatformProviderFeature(db, {
    userId: session.user.id,
    connectionId,
    idempotencyKey: idempotencyKey!,
    requestId: requestIdFor(request),
    feature: parsed.data,
  });
  return NextResponse.json(result, {
    status: result.status === 'succeeded' ? 201 : 202,
    headers: { 'cache-control': 'no-store' },
  });
});

function assertSameOrigin(request: Request & { nextUrl: URL }) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
}
