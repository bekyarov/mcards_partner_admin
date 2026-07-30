import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createPublicSiteBindingResolver,
  listSiteModerationSubmissions,
  submitSiteForReview,
} from '@/modules/sites';

const scopeSchema = z.object({
  organizationId: z.uuid(),
  audience: z.enum(['distributor', 'agency']),
});

const submitSchema = z
  .object({
    organizationId: z.uuid(),
    expectedDraftRevision: z.number().int().positive(),
  })
  .strict();

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId } = await context.params;
  const parsed = scopeSchema.safeParse({
    organizationId: request.nextUrl.searchParams.get('organizationId'),
    audience: request.nextUrl.searchParams.get('audience'),
  });
  if (!z.uuid().safeParse(siteId).success || !parsed.success) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Review request is invalid', 400);
  }
  const submissions = await listSiteModerationSubmissions(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteId,
    audience: parsed.data.audience,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(
    { items: submissions },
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
  const { siteId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  const parsed = submitSchema.safeParse(await request.json().catch(() => null));
  if (
    !z.uuid().safeParse(siteId).success ||
    !z.uuid().safeParse(idempotencyKey).success ||
    !parsed.success
  ) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError(
      'invalid_request',
      'Valid site and idempotency identities are required',
      400
    );
  }
  const result = await submitSiteForReview(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteId,
    expectedDraftRevision: parsed.data.expectedDraftRevision,
    idempotencyKey: idempotencyKey!,
    bindingResolver: createPublicSiteBindingResolver(),
    requestId: requestIdFor(request),
  });
  return NextResponse.json(result, {
    status: result.replayed ? 200 : 201,
    headers: { 'cache-control': 'no-store' },
  });
});
