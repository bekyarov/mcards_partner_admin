import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  getSite,
  siteTypes,
  validateSiteForPublication,
  validateSiteDocument,
} from '@/modules/sites';

const bodySchema = z
  .object({
    organizationId: z.uuid(),
    siteType: z.enum(siteTypes),
    document: z.unknown(),
    mode: z.enum(['draft', 'publication']).default('draft'),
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
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!z.uuid().safeParse(siteId).success || !parsed.success) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Site ID is invalid', 400);
  }
  await getSite(db, {
    userId: session.user.id,
    siteId,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    requestId: requestIdFor(request),
  });
  const result =
    parsed.data.mode === 'publication'
      ? validateSiteForPublication(
          parsed.data.siteType,
          parsed.data.document
        )
      : validateSiteDocument(
          parsed.data.siteType,
          parsed.data.document
        );
  return NextResponse.json(
    {
      valid:
        result.document !== undefined &&
        !result.issues.some(({ severity }) => severity === 'error'),
      issues: result.issues,
    },
    { headers: { 'cache-control': 'no-store' } }
  );
});
