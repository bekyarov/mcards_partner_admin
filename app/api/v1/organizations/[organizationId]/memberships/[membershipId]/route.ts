import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { listAccessibleWorkspaces } from '@/modules/identity-access/application/accessible-workspaces';
import {
  MembershipManagementError,
  updateMembershipStatus,
} from '@/modules/identity-access/application/manage-membership';
import { updateMembershipGrant } from '@/modules/identity-access/application/update-membership-grant';
import {
  transferOrganizationOwnership,
  updateMembershipValidity,
} from '@/modules/identity-access/application/membership-lifecycle';

const updateSchema = z.discriminatedUnion('operation', [
  z.object({
    operation: z.literal('status'),
    status: z.enum(['active', 'suspended', 'ended']),
  }),
  z.object({
    operation: z.literal('grant'),
    roleTemplateIds: z.array(z.uuid()).min(1).max(10),
    accessScopeType: z.enum([
      'organization_only',
      'all_governed',
      'selected_distributors',
    ]),
    distributorOrganizationIds: z.array(z.uuid()).max(200).default([]),
  }),
  z.object({
    operation: z.literal('validity'),
    validUntil: z.iso.datetime({ offset: true }).nullable(),
  }),
  z.object({
    operation: z.literal('ownership_transfer'),
    targetMembershipId: z.uuid(),
    confirmation: z.string().min(1).max(200),
  }),
]);

export async function PATCH(
  request: Request,
  context: {
    params: Promise<{ organizationId: string; membershipId: string }>;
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
  const { organizationId, membershipId } = await context.params;
  if (
    !z.uuid().safeParse(organizationId).success ||
    !z.uuid().safeParse(membershipId).success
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
  const body = await request.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const workspace = (await listAccessibleWorkspaces(db, session.user.id)).find(
    ({ organizationId: accessibleId }) => accessibleId === organizationId
  );
  if (!workspace) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  try {
    const common = {
      userId: session.user.id,
      organizationId,
      organizationType: workspace.type,
      membershipId,
      idempotencyKey: idempotencyKey!,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    };
    let result;
    if (parsed.data.operation === 'status') {
      result = await updateMembershipStatus(db, {
        ...common,
        status: parsed.data.status,
      });
    } else if (parsed.data.operation === 'grant') {
      result = await updateMembershipGrant(db, {
        ...common,
        roleTemplateIds: parsed.data.roleTemplateIds,
        accessScopeType: parsed.data.accessScopeType,
        distributorOrganizationIds: parsed.data.distributorOrganizationIds,
      });
    } else if (parsed.data.operation === 'validity') {
      result = await updateMembershipValidity(db, {
        ...common,
        validUntil: parsed.data.validUntil
          ? new Date(parsed.data.validUntil)
          : null,
      });
    } else {
      result = await transferOrganizationOwnership(db, {
        ...common,
        sourceMembershipId: membershipId,
        targetMembershipId: parsed.data.targetMembershipId,
        confirmation: parsed.data.confirmation,
      });
    }
    return NextResponse.json(result);
  } catch (error) {
    const forbidden =
      error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict =
      error instanceof MembershipManagementError ||
      (error instanceof Error && error.name.startsWith('Idempotency'));
    return NextResponse.json(
      { error: forbidden ? 'request_access_denied' : conflict ? 'membership_conflict' : 'internal_error' },
      { status: forbidden ? 403 : conflict ? 409 : 500 }
    );
  }
}
