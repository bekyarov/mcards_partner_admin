import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  configurationKinds,
  setModerationPolicy,
} from '@/modules/program-config';

const bodySchema = z.object({
  configurationKind: z.union([z.enum(configurationKinds), z.literal('all')]),
  mode: z.enum(['direct', 'review_required']),
  expectedRevision: z.number().int().nonnegative(),
  validFrom: z.coerce.date().optional(),
  validUntil: z.coerce.date().nullable().optional(),
}).strict();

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
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await setModerationPolicy(db, {
      userId: session.user.id,
      organizationId,
      ...parsed.data,
      requestId: requestIdFor(request),
    }),
    { status: 201, headers: { 'cache-control': 'no-store' } }
  );
});
