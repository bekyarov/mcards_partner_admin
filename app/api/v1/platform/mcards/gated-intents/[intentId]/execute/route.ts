import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { executeApprovedMarketerAssignmentIntent } from '@/modules/integrations-mcards';

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { intentId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(intentId).success ||
    !z.uuid().safeParse(idempotencyKey).success
  ) {
    throw new ApiError(
      'invalid_request',
      'Valid intent and idempotency identities are required',
      400
    );
  }
  const result = await executeApprovedMarketerAssignmentIntent(db, {
    userId: session.user.id,
    intentId,
    idempotencyKey: idempotencyKey!,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(result, {
    status: 202,
    headers: { 'cache-control': 'no-store' },
  });
});
