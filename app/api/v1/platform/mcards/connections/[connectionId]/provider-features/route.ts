import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  loadPlatformProviderFeatureCatalog,
  syncPlatformProviderFeatureCatalog,
} from '@/modules/integrations-mcards';

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(40),
  query: z.string().trim().max(160).optional(),
});

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { connectionId } = await context.params;
  if (!z.uuid().safeParse(connectionId).success) {
    throw new ApiError('invalid_request', 'Connection ID is invalid', 400);
  }
  const parsed = querySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams)
  );
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await loadPlatformProviderFeatureCatalog(db, {
      userId: session.user.id,
      connectionId,
      requestId: requestIdFor(request),
      ...parsed.data,
    }),
    { headers: { 'cache-control': 'private, no-store' } }
  );
});

export const POST = apiHandler(async (request, context) => {
  assertSameOrigin(request);
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { connectionId } = await context.params;
  if (!z.uuid().safeParse(connectionId).success) {
    throw new ApiError('invalid_request', 'Connection ID is invalid', 400);
  }
  return NextResponse.json(
    await syncPlatformProviderFeatureCatalog(db, {
      userId: session.user.id,
      connectionId,
      requestId: requestIdFor(request),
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
