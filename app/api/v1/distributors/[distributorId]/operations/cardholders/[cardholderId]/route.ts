import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  cardholderProfilePatchSchema,
  loadMappedCardholder,
  updateCardholderProfile,
} from '@/modules/integrations-mcards';

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw new Error('Unauthorized');
  const { distributorId, cardholderId } = await context.params;
  if (
    !z.uuid().safeParse(distributorId).success ||
    !z.uuid().safeParse(cardholderId).success
  ) {
    throw new ApiError('invalid_request', 'Resource ID is invalid', 400);
  }
  return NextResponse.json(
    await loadMappedCardholder(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      cardholderId,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'private, no-store' } }
  );
});

const patchBodySchema = z.object({
  cardholder: cardholderProfilePatchSchema,
}).strict();

export const PATCH = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { distributorId, cardholderId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(distributorId).success
    || !z.uuid().safeParse(cardholderId).success
    || !z.uuid().safeParse(idempotencyKey).success
  ) {
    throw new ApiError(
      'invalid_request',
      'Valid resource IDs and a UUID idempotency key are required',
      400
    );
  }
  const parsed = patchBodySchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await updateCardholderProfile(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      cardholderId,
      patch: parsed.data.cardholder,
      idempotencyKey: idempotencyKey!,
      requestId: requestIdFor(request),
    }),
    {
      status: 202,
      headers: { 'cache-control': 'no-store' },
    }
  );
});
