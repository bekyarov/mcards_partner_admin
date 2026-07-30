import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  listPartnerMarketerAssignmentIntents,
  requestMarketerAssignmentIntent,
} from '@/modules/integrations-mcards';

const bodySchema = z
  .object({
    distributorOrganizationId: z.uuid(),
    connectionId: z.uuid(),
    document: z.unknown(),
    requestNote: z.string().trim().min(8).max(2_000),
  })
  .strict();

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { organizationId } = await context.params;
  if (!z.uuid().safeParse(organizationId).success) {
    throw new ApiError('invalid_request', 'Organization ID is invalid', 400);
  }
  return NextResponse.json(
    await listPartnerMarketerAssignmentIntents(db, {
      userId: session.user.id,
      partnerOrganizationId: organizationId,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});

export const POST = apiHandler(async (request, context) => {
  assertSameOrigin(request);
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { organizationId } = await context.params;
  if (!z.uuid().safeParse(organizationId).success) {
    throw new ApiError('invalid_request', 'Organization ID is invalid', 400);
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await requestMarketerAssignmentIntent(db, {
      userId: session.user.id,
      partnerOrganizationId: organizationId,
      requestId: requestIdFor(request),
      ...parsed.data,
    }),
    { status: 201, headers: { 'cache-control': 'no-store' } }
  );
});

function assertSameOrigin(request: Request & { nextUrl: URL }) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
}
