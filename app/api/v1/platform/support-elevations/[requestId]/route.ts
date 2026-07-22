import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  decideSupportElevation,
  revokeOwnSupportElevation,
  SupportElevationError,
} from '@/modules/identity-access';

const decisionSchema = z.object({
  action: z.enum(['approve', 'reject', 'revoke', 'revoke_own']),
  reason: z.string().trim().max(2_000).nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ requestId: string }> }
) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'invalid_origin' }, { status: 403 });
  }
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { requestId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(requestId).success ||
    !z.uuid().safeParse(idempotencyKey).success
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const parsed = decisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  try {
    const common = {
      userId: session.user.id,
      elevationRequestId: requestId,
      reason: parsed.data.reason,
      idempotencyKey: idempotencyKey!,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    };
    const result =
      parsed.data.action === 'revoke_own'
        ? await revokeOwnSupportElevation(db, common)
        : await decideSupportElevation(db, {
            ...common,
            action: parsed.data.action,
          });
    return NextResponse.json(result);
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
