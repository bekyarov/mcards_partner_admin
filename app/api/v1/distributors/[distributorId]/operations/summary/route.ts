import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadMappedDistributorSummary } from '@/modules/integrations-mcards';

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw new Error('Unauthorized');
  const { distributorId } = await context.params;
  if (!z.uuid().safeParse(distributorId).success) {
    return NextResponse.json({ error: { code: 'invalid_request' } }, { status: 400 });
  }
  return NextResponse.json(
    await loadMappedDistributorSummary(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});
