import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  listUatMCardsDistributorCards,
  providerUuidSchema,
} from '@/modules/integrations-mcards';
import { integrationErrorResponse } from '../../../route-support';

const querySchema = z.object({
  connectionId: z.uuid(),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ distributorId: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const { distributorId } = await context.params;
  const parsed = querySchema.safeParse({
    connectionId: new URL(request.url).searchParams.get('connectionId'),
  });
  if (
    !providerUuidSchema.safeParse(distributorId).success ||
    !parsed.success
  ) {
    return NextResponse.json(
      { error: 'invalid_request', issues: parsed.error?.issues },
      { status: 400 }
    );
  }
  try {
    const result = await listUatMCardsDistributorCards(db, {
      userId: session.user.id,
      connectionId: parsed.data.connectionId,
      distributorId,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    return integrationErrorResponse(error);
  }
}
