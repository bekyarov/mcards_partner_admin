import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { listAccessibleWorkspaces } from '@/modules/identity-access/application/accessible-workspaces';
import {
  InvitationManagementError,
  resendInvitation,
} from '@/modules/identity-access/application/invitations/manage-invitation';
import { attemptInvitationDelivery } from '@/modules/identity-access/application/invitations/attempt-invitation-delivery';
import { getInvitationTokenService } from '@/platform/security/invitation-token-config';

export async function POST(
  request: Request,
  context: {
    params: Promise<{ organizationId: string; invitationId: string }>;
  }
) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'invalid_origin' }, { status: 403 });
  }
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const { organizationId, invitationId } = await context.params;
  if (
    !z.uuid().safeParse(organizationId).success ||
    !z.uuid().safeParse(invitationId).success
  ) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const idempotencyKey = request.headers.get('idempotency-key');
  if (!z.uuid().safeParse(idempotencyKey).success) {
    return NextResponse.json(
      { error: 'idempotency_key_required' },
      { status: 400 }
    );
  }
  const workspace = (await listAccessibleWorkspaces(db, session.user.id)).find(
    ({ organizationId: accessibleId }) => accessibleId === organizationId
  );
  if (!workspace) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  try {
    const tokenService = getInvitationTokenService();
    const result = await resendInvitation(db, tokenService, {
      userId: session.user.id,
      organizationId,
      organizationType: workspace.type,
      invitationId,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      idempotencyKey: idempotencyKey!,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    const delivery = await attemptInvitationDelivery(
      db,
      tokenService,
      [result.invitationId]
    );
    return NextResponse.json({ ...result, deliveryStatus: delivery.status });
  } catch (error) {
    const forbidden =
      error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict =
      error instanceof InvitationManagementError ||
      (error instanceof Error &&
        (error.name.startsWith('Idempotency') ||
          error.name === 'InvitationInvariantError'));
    return NextResponse.json(
      { error: forbidden ? 'request_access_denied' : conflict ? 'invitation_conflict' : 'internal_error' },
      { status: forbidden ? 403 : conflict ? 409 : 500 }
    );
  }
}
