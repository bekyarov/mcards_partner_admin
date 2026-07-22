import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { listAccessibleWorkspaces } from '@/modules/identity-access/application/accessible-workspaces';
import {
  OrganizationInvariantError,
  requestDistributorTransfer,
} from '@/modules/organizations';

const requestSchema = z.object({
  distributorOrganizationId: z.uuid(),
  targetPartnerOrganizationId: z.uuid(),
  reason: z.string().trim().max(2_000).nullable().optional(),
  sourceRetainsHistoricalAccess: z.boolean().default(true),
  targetReceivesFullHistory: z.boolean().default(false),
  scheduledFor: z.iso.datetime({ offset: true }).nullable().optional(),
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
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { organizationId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(organizationId).success ||
    !z.uuid().safeParse(idempotencyKey).success
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const partner = (await listAccessibleWorkspaces(db, session.user.id)).find(
    (workspace) =>
      workspace.organizationId === organizationId && workspace.type === 'partner'
  );
  if (!partner) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  try {
    const result = await requestDistributorTransfer(db, {
      userId: session.user.id,
      sourcePartnerOrganizationId: organizationId,
      ...parsed.data,
      scheduledFor: parsed.data.scheduledFor
        ? new Date(parsed.data.scheduledFor)
        : null,
      idempotencyKey: idempotencyKey!,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const forbidden = error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict =
      error instanceof OrganizationInvariantError ||
      (error instanceof Error && error.name.startsWith('Idempotency'));
    return NextResponse.json(
      { error: forbidden ? 'request_access_denied' : conflict ? 'transfer_conflict' : 'internal_error' },
      { status: forbidden ? 403 : conflict ? 409 : 500 }
    );
  }
}
