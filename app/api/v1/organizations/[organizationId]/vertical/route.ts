import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  changeDistributorVertical,
  VerticalInvariantError,
  VerticalValidationError,
} from '@/modules/organizations';

const changeSchema = z
  .object({
    verticalKey: z
      .string()
      .trim()
      .regex(/^[a-z][a-z0-9_]{1,63}$/),
    verticalVersionId: z.uuid().nullable().optional(),
    reason: z.string().trim().min(1).max(1_000),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ organizationId: string }> }
) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'invalid_origin' }, { status: 403 });
  }
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const { organizationId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(organizationId).success ||
    !z.uuid().safeParse(idempotencyKey).success
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const parsed = changeSchema.safeParse(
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
      await changeDistributorVertical(db, {
        userId: session.user.id,
        distributorOrganizationId: organizationId,
        ...parsed.data,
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
      error instanceof VerticalValidationError ||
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
