import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadOperationalExport } from '@/modules/operational-data';

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { organizationId, exportId } = await context.params;
  if (
    !z.uuid().safeParse(organizationId).success ||
    !z.uuid().safeParse(exportId).success
  ) {
    throw new ApiError('invalid_request', 'Export target is invalid', 400);
  }
  const result = await loadOperationalExport(db, {
    userId: session.user.id,
    ownerOrganizationId: organizationId,
    audience: 'partner',
    exportId,
    requestId: requestIdFor(request),
  });
  if (
    request.nextUrl.searchParams.get('download') === '1' &&
    result.status === 'ready' &&
    result.artifact
  ) {
    return new NextResponse(result.artifact, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="mcards-portfolio-${exportId}.csv"`,
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  }
  return NextResponse.json(
    { ...result, artifact: undefined },
    { headers: { 'cache-control': 'private, no-store' } }
  );
});
