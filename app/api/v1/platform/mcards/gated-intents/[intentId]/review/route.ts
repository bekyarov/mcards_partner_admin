import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { reviewGatedProviderIntent } from '@/modules/integrations-mcards';

const bodySchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    reviewNote: z.string().trim().min(8).max(2_000),
  })
  .strict();

export const POST = apiHandler(async (request, context) => {
  assertSameOrigin(request);
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { intentId } = await context.params;
  if (!z.uuid().safeParse(intentId).success) {
    throw new ApiError('invalid_request', 'Intent ID is invalid', 400);
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await reviewGatedProviderIntent(db, {
      userId: session.user.id,
      intentId,
      requestId: requestIdFor(request),
      ...parsed.data,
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
