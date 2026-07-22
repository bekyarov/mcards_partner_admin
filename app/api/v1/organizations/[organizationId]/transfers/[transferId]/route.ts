import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { listAccessibleWorkspaces } from '@/modules/identity-access/application/accessible-workspaces';
import {
  decideDistributorTransfer,
  OrganizationInvariantError,
} from '@/modules/organizations';

const decisionSchema = z.object({
  action: z.enum(['approve', 'reject', 'cancel']),
  reason: z.string().trim().max(2_000).nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ organizationId: string; transferId: string }> }
) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'invalid_origin' }, { status: 403 });
  }
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { organizationId, transferId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(organizationId).success ||
    !z.uuid().safeParse(transferId).success ||
    !z.uuid().safeParse(idempotencyKey).success
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const parsed = decisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const partner = (await listAccessibleWorkspaces(db, session.user.id)).find(
    (workspace) =>
      workspace.organizationId === organizationId && workspace.type === 'partner'
  );
  if (!partner) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  try {
    const result = await decideDistributorTransfer(db, {
      userId: session.user.id,
      partnerOrganizationId: organizationId,
      transferId,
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
      { error: forbidden ? 'request_access_denied' : conflict ? 'transfer_conflict' : 'internal_error' },
      { status: forbidden ? 403 : conflict ? 409 : 500 }
    );
  }
}
