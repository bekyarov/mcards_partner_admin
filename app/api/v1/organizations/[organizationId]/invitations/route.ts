import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getSession } from '@/lib/auth/get-session';
import { issueInvitation } from '@/modules/identity-access/application/invitations/issue-invitation';
import { attemptInvitationDelivery } from '@/modules/identity-access/application/invitations/attempt-invitation-delivery';
import { getInvitationTokenService } from '@/platform/security/invitation-token-config';

const invitationSchema = z.object({
  email: z.email().max(320),
  roleTemplateId: z.uuid(),
  accessScopeType: z.enum([
    'organization_only',
    'all_governed',
    'selected_distributors',
  ]),
  distributorOrganizationIds: z.array(z.uuid()).max(200).default([]),
  expiresInDays: z.number().int().min(1).max(30).default(7),
});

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
  if (!z.uuid().safeParse(organizationId).success) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const idempotencyKey = request.headers.get('idempotency-key');
  if (!z.uuid().safeParse(idempotencyKey).success) {
    return NextResponse.json(
      { error: 'idempotency_key_required' },
      { status: 400 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = invitationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_request', issues: parsed.error.issues },
      { status: 400 }
    );
  }

  try {
    const tokenService = getInvitationTokenService();
    const result = await issueInvitation(db, tokenService, {
      userId: session.user.id,
      organizationId,
      email: parsed.data.email,
      roleTemplateId: parsed.data.roleTemplateId,
      accessScopeType: parsed.data.accessScopeType,
      distributorOrganizationIds: parsed.data.distributorOrganizationIds,
      expiresAt: new Date(
        Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000
      ),
      idempotencyKey: idempotencyKey!,
      requestId: crypto.randomUUID(),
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
    const errorName = error instanceof Error ? error.name : 'UnknownError';
    const status =
      errorName === 'RequestAccessDeniedError'
        ? 403
        : errorName === 'InvitationConflictError'
          ? 409
          : errorName === 'InvitationInvariantError'
            ? 400
            : 500;
    return NextResponse.json(
      { error: status === 500 ? 'internal_error' : toErrorCode(errorName) },
      { status }
    );
  }
}

function toErrorCode(errorName: string) {
  return errorName
    .replace(/Error$/, '')
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .toLowerCase();
}
