import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  listDistributorGatedProviderIntents,
  requestCurrencyRestrictionIntent,
  requestRoundUpIntent,
} from '@/modules/integrations-mcards';

const bodySchema = z.discriminatedUnion('intentKind', [
  z.object({
    intentKind: z.literal('currency_restrictions'),
    document: z.unknown(),
    requestNote: z.string(),
  }).strict(),
  z.object({
    intentKind: z.literal('round_up'),
    document: z.unknown(),
    requestNote: z.string(),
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
    await listDistributorGatedProviderIntents(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'private, no-store' } }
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
  if (!z.uuid().safeParse(distributorId).success) {
    throw new ApiError('invalid_request', 'Distributor ID is invalid', 400);
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  const common = {
    userId: session.user.id,
    distributorOrganizationId: distributorId,
    document: parsed.data.document,
    requestNote: parsed.data.requestNote,
    requestId: requestIdFor(request),
  };
  const result =
    parsed.data.intentKind === 'currency_restrictions'
      ? await requestCurrencyRestrictionIntent(db, common)
      : await requestRoundUpIntent(db, common);
  return NextResponse.json(result, {
    status: 202,
    headers: { 'cache-control': 'no-store' },
  });
});
