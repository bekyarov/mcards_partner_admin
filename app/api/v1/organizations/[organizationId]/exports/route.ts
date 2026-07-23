import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { requestOperationalExport } from '@/modules/operational-data';

const requestSchema = z.object({
  distributorOrganizationIds: z.array(z.uuid()).min(1).max(500),
  from: z.coerce.date(),
  to: z.coerce.date(),
  maxRows: z.number().int().min(1).max(10_000).default(10_000),
});

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { organizationId } = await context.params;
  if (!z.uuid().safeParse(organizationId).success) {
    throw new ApiError('invalid_request', 'Organization ID is invalid', 400);
  }
  const idempotencyKey = request.headers.get('idempotency-key');
  if (!z.uuid().safeParse(idempotencyKey).success) {
    throw new ApiError(
      'idempotency_key_required',
      'A UUID idempotency key is required',
      400
    );
  }
  const parsed = requestSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await requestOperationalExport(db, {
      userId: session.user.id,
      ownerOrganizationId: organizationId,
      audience: 'partner',
      requestId: requestIdFor(request),
      idempotencyKey: idempotencyKey!,
      ...parsed.data,
    }),
    { status: 202, headers: { 'cache-control': 'no-store' } }
  );
});
