import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { overrideGovernedSiteField } from '@/modules/sites';

const targetSchema = z.discriminatedUnion('scope', [
  z
    .object({
      scope: z.literal('theme'),
      path: z.string().trim().min(1).max(500),
    })
    .strict(),
  z
    .object({
      scope: z.literal('page'),
      pageId: z.uuid(),
      path: z.string().trim().min(1).max(500),
    })
    .strict(),
  z
    .object({
      scope: z.literal('section'),
      pageId: z.uuid(),
      sectionId: z.uuid(),
      path: z.string().trim().min(1).max(500),
    })
    .strict(),
]);
const bodySchema = z
  .object({
    distributorOrganizationId: z.uuid(),
    expectedDraftRevision: z.number().int().positive(),
    target: targetSchema,
    value: z.unknown(),
  })
  .strict();

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId } = await context.params;
  const parsed = bodySchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!z.uuid().safeParse(siteId).success || !parsed.success) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError(
      'invalid_request',
      'Governed field request is invalid',
      400
    );
  }
  const site = await overrideGovernedSiteField(db, {
    userId: session.user.id,
    siteId,
    ...parsed.data,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(site.draft, {
    headers: { 'cache-control': 'no-store' },
  });
});
