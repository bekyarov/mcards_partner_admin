import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { listAccessibleWorkspaces } from '@/modules/identity-access/application/accessible-workspaces';
import {
  archiveOrganizationAsPlatform,
  OrganizationInvariantError,
  updateOrganizationSettings,
} from '@/modules/organizations';

const updateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100).nullable().optional(),
  timeZone: z.string().trim().min(1).max(64),
  defaultCurrency: z.string().regex(/^[A-Z]{3}$/),
  legalName: z.string().trim().max(200).nullable().optional(),
  supportEmail: z.union([z.email().max(320), z.literal(''), z.null()]).optional(),
  billingEmail: z.union([z.email().max(320), z.literal(''), z.null()]).optional(),
  vertical: z.string().trim().max(100).nullable().optional(),
  contactEmail: z.union([z.email().max(320), z.literal(''), z.null()]).optional(),
  contactPhone: z.string().trim().max(32).nullable().optional(),
  websiteUrl: z.union([z.url().max(2048), z.literal(''), z.null()]).optional(),
  brandColor: z.union([z.string().regex(/^#[0-9A-Fa-f]{6}$/), z.literal(''), z.null()]).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ organizationId: string }> }
) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'invalid_origin' }, { status: 403 });
  }
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { organizationId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(organizationId).success ||
    !z.uuid().safeParse(idempotencyKey).success
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_request', issues: parsed.error.issues },
      { status: 400 }
    );
  }
  const workspace = (await listAccessibleWorkspaces(db, session.user.id)).find(
    ({ organizationId: accessibleId }) => accessibleId === organizationId
  );
  if (!workspace) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  try {
    const result = await updateOrganizationSettings(db, {
      userId: session.user.id,
      organizationId,
      organizationType: workspace.type,
      ...parsed.data,
      idempotencyKey: idempotencyKey!,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result);
  } catch (error) {
    const forbidden = error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict =
      error instanceof OrganizationInvariantError ||
      (error instanceof Error && error.name.startsWith('Idempotency'));
    return NextResponse.json(
      { error: forbidden ? 'request_access_denied' : conflict ? 'organization_conflict' : 'internal_error' },
      { status: forbidden ? 403 : conflict ? 409 : 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ organizationId: string }> }
) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'invalid_origin' }, { status: 403 });
  }
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { organizationId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (!z.uuid().safeParse(organizationId).success || !z.uuid().safeParse(idempotencyKey).success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  try {
    const result = await archiveOrganizationAsPlatform(db, {
      userId: session.user.id,
      organizationId,
      idempotencyKey: idempotencyKey!,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result);
  } catch (error) {
    const forbidden = error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict = error instanceof OrganizationInvariantError || (error instanceof Error && error.name.startsWith('Idempotency'));
    return NextResponse.json({ error: forbidden ? 'request_access_denied' : conflict ? 'organization_conflict' : 'internal_error' }, { status: forbidden ? 403 : conflict ? 409 : 500 });
  }
}
