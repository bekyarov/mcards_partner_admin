import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  updateVerticalDraft,
  VerticalInvariantError,
  VerticalValidationError,
} from '@/modules/organizations';

const updateSchema = z.object({ definition: z.unknown() }).strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ key: string; versionId: string }> }
) {
  const origin = request.headers.get('origin');
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    origin !== new URL(request.url).origin ||
    !z.uuid().safeParse(idempotencyKey).success
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const { key, versionId } = await context.params;
  const parsed = updateSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (
    !parsed.success ||
    !/^[a-z][a-z0-9_]{1,63}$/.test(key) ||
    !z.uuid().safeParse(versionId).success
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await updateVerticalDraft(db, {
        userId: session.user.id,
        key,
        versionId,
        definition: parsed.data.definition,
        idempotencyKey: idempotencyKey!,
        requestId:
          request.headers.get('x-request-id') ?? crypto.randomUUID(),
      })
    );
  } catch (error) {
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
        ...(invalid ? { issues: error.issues } : {}),
        ...(error instanceof VerticalInvariantError
          ? { code: error.code, message: error.message }
          : {}),
      },
      { status: forbidden ? 403 : invalid ? 400 : conflict ? 409 : 500 }
    );
  }
}
