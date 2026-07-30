import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { mapProviderFeatureCatalogLink } from '@/modules/integrations-mcards';

const bodySchema = z.object({
  featureKey: z.string().regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/),
  providerFeatureId: z.uuid(),
}).strict();

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { connectionId } = await context.params;
  if (!z.uuid().safeParse(connectionId).success) {
    throw new ApiError('invalid_request', 'Connection ID is invalid', 400);
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await mapProviderFeatureCatalogLink(db, {
      userId: session.user.id,
      connectionId,
      requestId: requestIdFor(request),
      ...parsed.data,
    }),
    { status: 201, headers: { 'cache-control': 'no-store' } }
  );
});
