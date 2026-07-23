import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { checkMCardsConnectionHealth } from '@/modules/integrations-mcards';
import {
  idempotencyKey,
  integrationErrorResponse,
  rejectInvalidOrigin,
} from '../../../route-support';

export async function POST(
  request: Request,
  context: { params: Promise<{ connectionId: string }> }
) {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const key = idempotencyKey(request);
  const { connectionId } = await context.params;
  if (!key || !z.uuid().safeParse(connectionId).success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await checkMCardsConnectionHealth(db, {
        userId: session.user.id,
        connectionId,
        idempotencyKey: key,
        requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
      })
    );
  } catch (error) {
    return integrationErrorResponse(error);
  }
}
