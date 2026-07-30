import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  executeProviderWebhookCommand,
  listProviderWebhookDesiredState,
} from '@/modules/integrations-mcards';

const createSchema = z.object({
  connectionId: z.uuid(),
  action: z.literal('create'),
  desiredState: z.unknown(),
}).strict();

export const GET = apiHandler(async (request) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const connectionId = request.nextUrl.searchParams.get('connectionId');
  if (connectionId && !z.uuid().safeParse(connectionId).success) {
    throw new ApiError('invalid_request', 'Connection ID is invalid', 400);
  }
  return NextResponse.json(
    await listProviderWebhookDesiredState(db, {
      userId: session.user.id,
      connectionId: connectionId ?? undefined,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'private, no-store' } }
  );
});

export const POST = apiHandler(async (request) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const idempotencyKey = request.headers.get('idempotency-key');
  if (!z.uuid().safeParse(idempotencyKey).success) {
    throw new ApiError(
      'invalid_request',
      'A UUID idempotency key is required',
      400
    );
  }
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await executeProviderWebhookCommand(db, {
      userId: session.user.id,
      ...parsed.data,
      idempotencyKey: idempotencyKey!,
      requestId: requestIdFor(request),
    }),
    {
      status: 202,
      headers: { 'cache-control': 'no-store' },
    }
  );
});
