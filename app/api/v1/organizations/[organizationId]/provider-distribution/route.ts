import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadAgencyDistributionDiagnostics } from '@/modules/integrations-mcards';

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(40),
  featureId: z.uuid().optional(),
  syndicationId: z.uuid().optional(),
  assignmentId: z.uuid().optional(),
});

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { organizationId } = await context.params;
  if (!z.uuid().safeParse(organizationId).success) {
    throw new ApiError('invalid_request', 'Organization ID is invalid', 400);
  }
  const parsed = querySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams)
  );
  if (!parsed.success) throw ApiError.validation(parsed.error);
  const result = await loadAgencyDistributionDiagnostics(db, {
    userId: session.user.id,
    partnerOrganizationId: organizationId,
    requestId: requestIdFor(request),
    ...parsed.data,
  });
  return NextResponse.json(result, {
    headers: { 'cache-control': 'private, no-store' },
  });
});
