import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { changeCardStatus } from '@/modules/integrations-mcards';

const bodySchema = z.object({
  action: z.enum(['enable', 'disable']),
  confirmed: z.literal(true),
  reason: z.string().trim().min(8).max(1_000),
}).strict();

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { distributorId, cardholderId, issuedCardId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(distributorId).success
    || !z.uuid().safeParse(cardholderId).success
    || !z.uuid().safeParse(issuedCardId).success
    || !z.uuid().safeParse(idempotencyKey).success
  ) {
    throw new ApiError(
      'invalid_request',
      'Valid resource IDs and a UUID idempotency key are required',
      400
    );
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await changeCardStatus(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      cardholderId,
      cardId: issuedCardId,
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
