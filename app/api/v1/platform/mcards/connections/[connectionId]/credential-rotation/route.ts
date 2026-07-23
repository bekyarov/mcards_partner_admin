import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { rotateMCardsConnectionCredential } from '@/modules/integrations-mcards';
import {
  idempotencyKey,
  integrationErrorResponse,
  rejectInvalidOrigin,
} from '../../../route-support';

const schema = z.object({
  credentialReference: z
    .string()
    .trim()
    .regex(/^env:MCARDS_[A-Z0-9_]{1,120}$/),
});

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
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!key || !z.uuid().safeParse(connectionId).success || !parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await rotateMCardsConnectionCredential(db, {
        userId: session.user.id,
        connectionId,
        credentialReference: parsed.data.credentialReference,
        idempotencyKey: key,
        requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
      })
    );
  } catch (error) {
    return integrationErrorResponse(error);
  }
}
