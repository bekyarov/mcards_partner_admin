import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { listAccessibleWorkspaces } from '@/modules/identity-access/application/accessible-workspaces';
import { submitInvitationBatch } from '@/modules/identity-access/application/invitations/submit-invitation-batch';
import { getInvitationTokenService } from '@/platform/security/invitation-token-config';

const submitSchema = z.object({
  preflightId: z.uuid(),
  rows: z
    .array(
      z.object({
        clientRowId: z.string().min(1).max(100),
        decision: z.enum(['invite', 'keep', 'resend', 'replace', 'skip']),
      })
    )
    .max(200)
    .refine(
      (rows) => new Set(rows.map(({ clientRowId }) => clientRowId)).size === rows.length,
      'clientRowId decisions must be unique'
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
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(organizationId).success ||
    !z.uuid().safeParse(idempotencyKey).success
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const parsed = submitSchema.safeParse(await request.json().catch(() => null));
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
    const result = await submitInvitationBatch(
      db,
      getInvitationTokenService(),
      {
        userId: session.user.id,
        organizationId,
        organizationType: workspace.type,
        preflightId: parsed.data.preflightId,
        rows: parsed.data.rows,
        idempotencyKey: idempotencyKey!,
        requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
      }
    );
    return NextResponse.json(result);
  } catch (error) {
    const forbidden =
      error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict =
      error instanceof Error &&
      (error.name === 'InvitationInvariantError' ||
        error.name.startsWith('Idempotency'));
    return NextResponse.json(
      { error: forbidden ? 'request_access_denied' : conflict ? 'batch_conflict' : 'internal_error' },
      { status: forbidden ? 403 : conflict ? 409 : 500 }
    );
  }
}
