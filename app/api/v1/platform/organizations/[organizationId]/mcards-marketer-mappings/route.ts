import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createAgencyMarketerMapping,
  listAgencyMarketerMappings,
} from '@/modules/integrations-mcards';

const createSchema = z.object({
  connectionId: z.uuid(),
  marketerExternalId: z.uuid(),
  associationConfirmed: z.literal(true),
  reviewNote: z.string().trim().min(1).max(2_000).optional(),
});

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { organizationId } = await context.params;
  if (!z.uuid().safeParse(organizationId).success) {
    throw new ApiError('invalid_request', 'Organization ID is invalid', 400);
  }
  const mappings = await listAgencyMarketerMappings(db, {
    userId: session.user.id,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(
    {
      mappings: mappings.filter(
        ({ partnerOrganizationId }) =>
          partnerOrganizationId === organizationId
      ),
    },
    { headers: { 'cache-control': 'private, no-store' } }
  );
});

export const POST = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { organizationId } = await context.params;
  if (!z.uuid().safeParse(organizationId).success) {
    throw new ApiError('invalid_request', 'Organization ID is invalid', 400);
  }
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  const result = await createAgencyMarketerMapping(db, {
    userId: session.user.id,
    partnerOrganizationId: organizationId,
    requestId: requestIdFor(request),
    ...parsed.data,
  });
  return NextResponse.json(result, {
    status: 201,
    headers: { 'cache-control': 'no-store' },
  });
});
