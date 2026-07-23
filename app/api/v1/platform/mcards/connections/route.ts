import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createMCardsConnection,
  loadPlatformMCardsManagement,
} from '@/modules/integrations-mcards';
import {
  idempotencyKey,
  integrationErrorResponse,
  rejectInvalidOrigin,
} from '../route-support';

const createSchema = z.object({
  environment: z.enum(['uat', 'production']),
  name: z.string().trim().min(1).max(120),
  apiBaseUrl: z.url().max(2_000),
  credentialReference: z
    .string()
    .trim()
    .regex(/^env:MCARDS_[A-Z0-9_]{1,120}$/),
  capabilities: z
    .array(z.string().regex(/^[a-z][a-z0-9_.-]{0,79}$/))
    .max(40)
    .optional(),
});

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  try {
    const result = await loadPlatformMCardsManagement(db, {
      userId: session.user.id,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result);
  } catch (error) {
    return integrationErrorResponse(error);
  }
}

export async function POST(request: Request) {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const key = idempotencyKey(request);
  if (!key) {
    return NextResponse.json(
      { error: 'idempotency_key_required' },
      { status: 400 }
    );
  }
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_request', issues: parsed.error.issues },
      { status: 400 }
    );
  }
  try {
    const result = await createMCardsConnection(db, {
      userId: session.user.id,
      ...parsed.data,
      idempotencyKey: key,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return integrationErrorResponse(error);
  }
}
