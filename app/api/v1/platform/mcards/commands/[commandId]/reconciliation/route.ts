import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { recordProviderCommandManualReconciliation } from '@/modules/integrations-mcards';

const bodySchema = z.object({
  outcome: z.enum(['matched', 'divergent']),
  evidenceReference: z.string().trim().min(3).max(240),
  reason: z.string().trim().min(8).max(1_000),
  providerUrl: z.url().refine(
    (value) => new URL(value).protocol === 'https:',
    'Provider URL must use HTTPS'
  ).optional(),
  providerResourceId: z.uuid().optional(),
}).strict();

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { commandId } = await context.params;
  if (!z.uuid().safeParse(commandId).success) {
    throw new ApiError('invalid_request', 'Command ID is invalid', 400);
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await recordProviderCommandManualReconciliation(db, {
      userId: session.user.id,
      commandId,
      requestId: requestIdFor(request),
      ...parsed.data,
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});
