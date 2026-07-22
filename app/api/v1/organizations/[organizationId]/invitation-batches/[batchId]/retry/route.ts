import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  InvitationInvariantError,
  listAccessibleWorkspaces,
  retryInvitationBatchDeliveries,
} from '@/modules/identity-access';
import { getInvitationTokenService } from '@/platform/security/invitation-token-config';

export async function POST(
  request: Request,
  context: {
    params: Promise<{ organizationId: string; batchId: string }>;
  }
) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'invalid_origin' }, { status: 403 });
  }
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { organizationId, batchId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    !z.uuid().safeParse(organizationId).success ||
    !z.uuid().safeParse(batchId).success ||
    !z.uuid().safeParse(idempotencyKey).success
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const workspace = (await listAccessibleWorkspaces(db, session.user.id)).find(
    ({ organizationId: accessibleId }) => accessibleId === organizationId
  );
  if (!workspace) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  try {
    const result = await retryInvitationBatchDeliveries(
      db,
      getInvitationTokenService(),
      {
        userId: session.user.id,
        organizationId,
        organizationType: workspace.type,
        batchId,
        idempotencyKey: idempotencyKey!,
        requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
      }
    );
    return NextResponse.json(result);
  } catch (error) {
    const forbidden = error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict =
      error instanceof InvitationInvariantError ||
      (error instanceof Error && error.name.startsWith('Idempotency'));
    return NextResponse.json(
      { error: forbidden ? 'request_access_denied' : conflict ? 'batch_conflict' : 'internal_error' },
      { status: forbidden ? 403 : conflict ? 409 : 500 }
    );
  }
}
