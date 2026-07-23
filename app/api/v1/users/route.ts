import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  issueInvitation,
  loadPlatformUserManagement,
} from '@/modules/identity-access';
import { attemptInvitationDelivery } from '@/modules/identity-access/application/invitations/attempt-invitation-delivery';
import { getInvitationTokenService } from '@/platform/security/invitation-token-config';

const createSchema = z.object({
  organizationId: z.uuid(),
  organizationType: z.enum(['partner', 'distributor']),
  email: z.email().max(320),
  roleTemplateId: z.uuid(),
});

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try {
    const model = await loadPlatformUserManagement(db, {
      userId: session.user.id,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(model, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    const forbidden = error instanceof Error && error.name === 'RequestAccessDeniedError';
    return NextResponse.json({ error: forbidden ? 'request_access_denied' : 'internal_error' }, { status: forbidden ? 403 : 500 });
  }
}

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
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  try {
    const tokenService = getInvitationTokenService();
    const result = await issueInvitation(db, tokenService, {
      userId: session.user.id,
      organizationId: parsed.data.organizationId,
      email: parsed.data.email,
      roleTemplateId: parsed.data.roleTemplateId,
      accessScopeType: parsed.data.organizationType === 'partner' ? 'all_governed' : 'organization_only',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      idempotencyKey: idempotencyKey!,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    const delivery = await attemptInvitationDelivery(
      db,
      tokenService,
      [result.invitationId]
    );
    return NextResponse.json(
      { ...result, deliveryStatus: delivery.status },
      { status: 201 }
    );
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    const status = name === 'RequestAccessDeniedError' ? 403 : name === 'InvitationConflictError' ? 409 : name === 'InvitationInvariantError' ? 400 : 500;
    return NextResponse.json({ error: status === 500 ? 'internal_error' : 'invitation_conflict' }, { status });
  }
}
