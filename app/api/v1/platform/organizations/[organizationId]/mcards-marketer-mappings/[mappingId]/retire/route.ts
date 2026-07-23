import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  listAgencyMarketerMappings,
  retireAgencyMarketerMapping,
} from '@/modules/integrations-mcards';

const retireSchema = z.object({
  reason: z.string().trim().min(1).max(2_000),
});

export const POST = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { organizationId, mappingId } = await context.params;
  if (
    !z.uuid().safeParse(organizationId).success ||
    !z.uuid().safeParse(mappingId).success
  ) {
    throw new ApiError('invalid_request', 'Mapping target is invalid', 400);
  }
  const parsed = retireSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  const mappings = await listAgencyMarketerMappings(db, {
    userId: session.user.id,
    requestId: requestIdFor(request),
  });
  if (
    !mappings.some(
      (mapping) =>
        mapping.id === mappingId &&
        mapping.partnerOrganizationId === organizationId
    )
  ) {
    throw ApiError.notFound('Agency Marketer mapping was not found');
  }
  const result = await retireAgencyMarketerMapping(db, {
    userId: session.user.id,
    mappingId,
    reason: parsed.data.reason,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(result, {
    headers: { 'cache-control': 'no-store' },
  });
});
