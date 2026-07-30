import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { createSite, getSiteForOwner, siteTypes } from '@/modules/sites';

const createSiteSchema = z
  .object({
    ownerOrganizationId: z.uuid(),
    siteType: z.enum(siteTypes),
    presetKey: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export const POST = apiHandler(async (request) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const parsed = createSiteSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await createSite(db, {
      userId: session.user.id,
      requestId: requestIdFor(request),
      signupHandoffUrl:
        request.nextUrl.protocol === 'https:'
          ? new URL(
              '/networks/sign-up',
              request.nextUrl.origin
            ).toString()
          : undefined,
      ...parsed.data,
    }),
    { status: 201, headers: { 'cache-control': 'no-store' } }
  );
});

export const GET = apiHandler(async (request) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const parsed = createSiteSchema.safeParse({
    ownerOrganizationId: request.nextUrl.searchParams.get(
      'ownerOrganizationId'
    ),
    siteType: request.nextUrl.searchParams.get('siteType'),
  });
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await getSiteForOwner(db, {
      userId: session.user.id,
      ownerOrganizationId: parsed.data.ownerOrganizationId,
      siteType: parsed.data.siteType,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});
