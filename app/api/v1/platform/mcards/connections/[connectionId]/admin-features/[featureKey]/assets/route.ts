import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  providerFeatureAssetPurposes,
  stagePlatformAdminFeatureAsset,
} from '@/modules/integrations-mcards';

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
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > 6 * 1024 * 1024) {
    throw new ApiError('payload_too_large', 'Asset upload is too large', 413);
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  const purpose = z.enum(providerFeatureAssetPurposes).safeParse(
    form?.get('purpose')
  );
  if (!(file instanceof File) || !purpose.success) {
    throw new ApiError(
      'invalid_request',
      'A valid provider feature image and purpose are required',
      400
    );
  }
  return NextResponse.json(
    await stagePlatformAdminFeatureAsset(db, {
      userId: session.user.id,
      connectionId,
      featureKey,
      purpose: purpose.data,
      fileName: file.name,
      contentType: file.type,
      bytes: new Uint8Array(await file.arrayBuffer()),
      requestId: requestIdFor(request),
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
