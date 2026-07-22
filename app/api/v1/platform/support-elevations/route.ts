import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  requestSupportElevation,
  SupportElevationError,
} from '@/modules/identity-access';

const requestSchema = z.object({
  organizationId: z.uuid(),
  profile: z.enum(['read_only', 'user_support']),
  reason: z.string().trim().min(1).max(2_000),
  durationMinutes: z.number().int().min(15).max(240),
});

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'invalid_origin' }, { status: 403 });
  }
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const idempotencyKey = request.headers.get('idempotency-key');
  if (!z.uuid().safeParse(idempotencyKey).success) {
    return NextResponse.json({ error: 'idempotency_key_required' }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  try {
    const result = await requestSupportElevation(db, {
      userId: session.user.id,
      ...parsed.data,
      idempotencyKey: idempotencyKey!,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const forbidden = error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict =
      error instanceof SupportElevationError ||
      (error instanceof Error && error.name.startsWith('Idempotency'));
    return NextResponse.json(
      { error: forbidden ? 'request_access_denied' : conflict ? 'support_elevation_conflict' : 'internal_error' },
      { status: forbidden ? 403 : conflict ? 409 : 500 }
    );
  }
}
