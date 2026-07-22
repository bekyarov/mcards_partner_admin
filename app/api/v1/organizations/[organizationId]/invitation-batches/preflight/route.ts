import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { listAccessibleWorkspaces } from '@/modules/identity-access/application/accessible-workspaces';
import { preflightInvitationBatch } from '@/modules/identity-access/application/invitations/preflight-invitation-batch';

const preflightSchema = z.object({
  defaults: z.object({
    roleTemplateId: z.uuid(),
    accessScopeType: z.enum([
      'organization_only',
      'all_governed',
      'selected_distributors',
    ]),
    distributorOrganizationIds: z.array(z.uuid()).max(200).default([]),
    expiresInDays: z.number().int().min(1).max(30).default(7),
  }),
  rows: z
    .array(
      z.object({
        clientRowId: z.string().min(1).max(100),
        email: z.string().min(1).max(500),
      })
    )
    .min(1)
    .max(200)
    .refine(
      (rows) => new Set(rows.map(({ clientRowId }) => clientRowId)).size === rows.length,
      'clientRowId values must be unique'
    ),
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
  const parsed = preflightSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_request', issues: parsed.error.issues },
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
    const result = await preflightInvitationBatch(db, {
      userId: session.user.id,
      organizationId,
      organizationType: workspace.type,
      roleTemplateId: parsed.data.defaults.roleTemplateId,
      accessScopeType: parsed.data.defaults.accessScopeType,
      distributorOrganizationIds:
        parsed.data.defaults.distributorOrganizationIds,
      expiresInDays: parsed.data.defaults.expiresInDays,
      rows: parsed.data.rows,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const forbidden =
      error instanceof Error && error.name === 'RequestAccessDeniedError';
    const invalid =
      error instanceof Error && error.name === 'InvitationInvariantError';
    return NextResponse.json(
      { error: forbidden ? 'request_access_denied' : invalid ? 'invalid_request' : 'internal_error' },
      { status: forbidden ? 403 : invalid ? 400 : 500 }
    );
  }
}
