import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  InvitationInvariantError,
  listAccessibleWorkspaces,
  loadInvitationBatchHistory,
} from '@/modules/identity-access';

export async function GET(
  request: Request,
  context: {
    params: Promise<{ organizationId: string; batchId: string }>;
  }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { organizationId, batchId } = await context.params;
  if (!z.uuid().safeParse(organizationId).success || !z.uuid().safeParse(batchId).success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const workspace = (await listAccessibleWorkspaces(db, session.user.id)).find(
    ({ organizationId: accessibleId }) => accessibleId === organizationId
  );
  if (!workspace) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  try {
    const result = await loadInvitationBatchHistory(db, {
      userId: session.user.id,
      organizationId,
      organizationType: workspace.type,
      batchId,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    const forbidden = error instanceof Error && error.name === 'RequestAccessDeniedError';
    const notFound = error instanceof InvitationInvariantError;
    return NextResponse.json(
      { error: forbidden ? 'request_access_denied' : notFound ? 'not_found' : 'internal_error' },
      { status: forbidden ? 403 : notFound ? 404 : 500 }
    );
  }
}
