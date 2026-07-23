import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { setMCardsConnectionStatus } from '@/modules/integrations-mcards';
import {
  idempotencyKey,
  integrationErrorResponse,
  rejectInvalidOrigin,
} from '../../route-support';

const updateSchema = z.object({ status: z.enum(['draft', 'active', 'disabled']) });

export async function PATCH(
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
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  try {
    const result = await setMCardsConnectionStatus(db, {
      userId: session.user.id,
      connectionId,
      status: parsed.data.status,
      idempotencyKey: key,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result);
  } catch (error) {
    return integrationErrorResponse(error);
  }
}
