import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { IdentityManagementError, updateUserIdentity } from '@/modules/identity-access';

const updateSchema = z.object({
  name: z.string().trim().max(100).nullable().optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  identityStatus: z.enum(['active', 'disabled', 'archived']).optional(),
  revokeSessions: z.boolean().optional(),
});

async function mutate(request: Request, userId: string, forceArchive = false) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) return NextResponse.json({ error: 'invalid_origin' }, { status: 403 });
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const idempotencyKey = request.headers.get('idempotency-key');
  if (!z.uuid().safeParse(userId).success || !z.uuid().safeParse(idempotencyKey).success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const parsed = forceArchive ? { success: true as const, data: { identityStatus: 'archived' as const, revokeSessions: true } } : updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  try {
    const result = await updateUserIdentity(db, {
      actorUserId: session.user.id,
      targetUserId: userId,
      ...parsed.data,
      idempotencyKey: idempotencyKey!,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result);
  } catch (error) {
    const forbidden = error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict = error instanceof IdentityManagementError || (error instanceof Error && error.name.startsWith('Idempotency'));
    return NextResponse.json({ error: forbidden ? 'request_access_denied' : conflict ? 'identity_conflict' : 'internal_error' }, { status: forbidden ? 403 : conflict ? 409 : 500 });
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ userId: string }> }) {
  return mutate(request, (await context.params).userId);
}

export async function DELETE(request: Request, context: { params: Promise<{ userId: string }> }) {
  return mutate(request, (await context.params).userId, true);
}
