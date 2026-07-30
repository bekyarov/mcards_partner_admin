import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createVerticalDraft,
  loadPlatformVerticalManagement,
  VerticalInvariantError,
  VerticalValidationError,
} from '@/modules/organizations';

const createSchema = z
  .object({
    key: z.string().trim().regex(/^[a-z][a-z0-9_]{1,63}$/),
    definition: z.unknown(),
  })
  .strict();

function mutationGuard(request: Request) {
  const origin = request.headers.get('origin');
  const idempotencyKey = request.headers.get('idempotency-key');
  return {
    valid:
      origin === new URL(request.url).origin &&
      z.uuid().safeParse(idempotencyKey).success,
    idempotencyKey,
  };
}

function verticalError(error: unknown) {
  const forbidden =
    error instanceof Error && error.name === 'RequestAccessDeniedError';
  const invalid = error instanceof VerticalValidationError;
  const conflict =
    error instanceof VerticalInvariantError ||
    (error instanceof Error && error.name.startsWith('Idempotency'));
  return NextResponse.json(
    {
      error: forbidden
        ? 'request_access_denied'
        : invalid
          ? 'invalid_vertical'
          : conflict
            ? 'vertical_conflict'
            : 'internal_error',
      ...(error instanceof VerticalValidationError
        ? { issues: error.issues }
        : {}),
      ...(error instanceof VerticalInvariantError
        ? { code: error.code, message: error.message }
        : {}),
    },
    { status: forbidden ? 403 : invalid ? 400 : conflict ? 409 : 500 }
  );
}

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  try {
    return NextResponse.json(
      await loadPlatformVerticalManagement(db, {
        userId: session.user.id,
        requestId:
          request.headers.get('x-request-id') ?? crypto.randomUUID(),
      }),
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    return verticalError(error);
  }
}

export async function POST(request: Request) {
  const guard = mutationGuard(request);
  if (!guard.valid) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const parsed = createSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_request', issues: parsed.error.issues },
      { status: 400 }
    );
  }
  try {
    return NextResponse.json(
      await createVerticalDraft(db, {
        userId: session.user.id,
        ...parsed.data,
        idempotencyKey: guard.idempotencyKey!,
        requestId:
          request.headers.get('x-request-id') ?? crypto.randomUUID(),
      }),
      { status: 201 }
    );
  } catch (error) {
    return verticalError(error);
  }
}
