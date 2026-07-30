import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { issueEntitlementGrant } from '@/modules/program-config';

const bodySchema = z.object({
  featureKey: z.string().regex(/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/),
  effect: z.enum(['allow', 'deny']),
  priority: z.number().int().min(-100_000).max(100_000),
  constraints: z.object({
    limits: z.record(z.string(), z.number().nonnegative()).optional(),
    allowedValues: z.record(z.string(), z.array(z.string())).optional(),
  }).strict().optional(),
  transferBehavior: z.enum([
    'retain',
    'revoke',
    'inherit_from_target',
    'requires_review',
  ]),
  validFrom: z.coerce.date().optional(),
  validUntil: z.coerce.date().nullable().optional(),
  sourceReference: z.string().trim().min(3).max(240),
}).strict();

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
  return NextResponse.json(
    await issueEntitlementGrant(db, {
      userId: session.user.id,
      subjectOrganizationId: distributorId,
      ...parsed.data,
      requestId: requestIdFor(request),
    }),
    { status: 201, headers: { 'cache-control': 'no-store' } }
  );
});
