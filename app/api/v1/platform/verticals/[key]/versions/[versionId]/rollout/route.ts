import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  rolloutVerticalVersion,
  VerticalInvariantError,
} from '@/modules/organizations';

const rolloutSchema = z.object({
  reason: z.string().trim().min(1).max(1_000),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ key: string; versionId: string }> }
) {
  const origin = request.headers.get('origin');
  const idempotencyKey = request.headers.get('idempotency-key');
  const session = await getSession();
  const { key, versionId } = await context.params;
  const parsed = rolloutSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (
    origin !== new URL(request.url).origin ||
    !z.uuid().safeParse(idempotencyKey).success ||
    !/^[a-z][a-z0-9_]{1,63}$/.test(key) ||
    !z.uuid().safeParse(versionId).success ||
    !parsed.success
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await rolloutVerticalVersion(db, {
        userId: session.user.id,
        key,
        versionId,
        reason: parsed.data.reason,
        idempotencyKey: idempotencyKey!,
        requestId:
          request.headers.get('x-request-id') ?? crypto.randomUUID(),
      })
    );
  } catch (error) {
    const forbidden =
      error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict =
      error instanceof VerticalInvariantError ||
      (error instanceof Error && error.name.startsWith('Idempotency'));
    return NextResponse.json(
      {
        error: forbidden
          ? 'request_access_denied'
          : conflict
            ? 'vertical_conflict'
            : 'internal_error',
        ...(error instanceof VerticalInvariantError
          ? { code: error.code, message: error.message }
          : {}),
      },
      { status: forbidden ? 403 : conflict ? 409 : 500 }
    );
  }
}
