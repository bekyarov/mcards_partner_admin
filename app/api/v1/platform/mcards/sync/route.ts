import { NextResponse } from 'next/server';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadPlatformSyncDiagnostics } from '@/modules/operational-data';

export const GET = apiHandler(async (request) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  return NextResponse.json(
    await loadPlatformSyncDiagnostics(db, {
      userId: session.user.id,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'private, no-store' } }
  );
});
