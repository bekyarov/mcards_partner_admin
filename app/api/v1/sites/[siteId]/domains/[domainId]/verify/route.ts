import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createVercelSiteDomainProvider,
  siteTypes,
  verifySiteDomain,
} from '@/modules/sites';

const bodySchema = z.object({
  organizationId: z.uuid(),
  siteType: z.enum(siteTypes),
});

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId, domainId } = await context.params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (
    !z.uuid().safeParse(siteId).success ||
    !z.uuid().safeParse(domainId).success ||
    !parsed.success
  ) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Domain request is invalid', 400);
  }
  const domain = await verifySiteDomain(
    db,
    createVercelSiteDomainProvider(),
    {
      userId: session.user.id,
      ownerOrganizationId: parsed.data.organizationId,
      siteType: parsed.data.siteType,
      siteId,
      domainId,
      requestId: requestIdFor(request),
    }
  );
  return NextResponse.json(domain, {
    headers: { 'cache-control': 'no-store' },
  });
});
