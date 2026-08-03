import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  executeDistributorFeatureCommand,
  loadDistributorFeatureBundle,
} from '@/modules/integrations-mcards';

const featureKey = z.string().regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/);
const commandSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('add'),
      featureKey,
      bundled: z.boolean().optional(),
    })
    .strict(),
  z.object({
    action: z.literal('set_bundle'),
    featureKey,
    bundled: z.boolean(),
  }).strict(),
  z.object({ action: z.literal('remove'), featureKey }).strict(),
  z.object({
    action: z.literal('reorder'),
    featureKeys: z.array(featureKey).max(100),
  }).strict(),
]);

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { distributorId } = await context.params;
  if (!z.uuid().safeParse(distributorId).success) {
    throw new ApiError('invalid_request', 'Distributor ID is invalid', 400);
  }
  return NextResponse.json(
    await loadDistributorFeatureBundle(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { distributorId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(distributorId).success
    || !z.uuid().safeParse(idempotencyKey).success
  ) {
    throw new ApiError(
      'invalid_request',
      'A valid Distributor ID and UUID idempotency key are required',
      400
    );
  }
  const parsed = commandSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await executeDistributorFeatureCommand(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      idempotencyKey: idempotencyKey!,
      requestId: requestIdFor(request),
      command: parsed.data,
    }),
    { status: 202, headers: { 'cache-control': 'no-store' } }
  );
});
