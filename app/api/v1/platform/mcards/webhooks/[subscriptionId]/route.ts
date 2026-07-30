import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { executeProviderWebhookCommand } from '@/modules/integrations-mcards';

const bodySchema = z.discriminatedUnion('action', [
  z.object({
    connectionId: z.uuid(),
    action: z.literal('update'),
    expectedRevision: z.number().int().min(1),
    desiredState: z.unknown(),
  }).strict(),
  z.object({
    connectionId: z.uuid(),
    action: z.literal('delete'),
    expectedRevision: z.number().int().min(1),
  }).strict(),
]);

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { subscriptionId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(subscriptionId).success
    || !z.uuid().safeParse(idempotencyKey).success
  ) {
    throw new ApiError(
      'invalid_request',
      'Valid subscription and idempotency IDs are required',
      400
    );
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await executeProviderWebhookCommand(db, {
      userId: session.user.id,
      subscriptionId,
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
