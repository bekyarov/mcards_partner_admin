import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadOperationalExport } from '@/modules/operational-data';

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { distributorId, exportId } = await context.params;
  if (
    !z.uuid().safeParse(distributorId).success ||
    !z.uuid().safeParse(exportId).success
  ) {
    throw new ApiError('invalid_request', 'Export target is invalid', 400);
  }
  const result = await loadOperationalExport(db, {
    userId: session.user.id,
    ownerOrganizationId: distributorId,
    audience: 'distributor',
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
        'content-disposition': `attachment; filename="mcards-operational-${exportId}.csv"`,
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  }
  const metadata = { ...result, artifact: undefined };
  return NextResponse.json(metadata, {
    headers: { 'cache-control': 'private, no-store' },
  });
});
