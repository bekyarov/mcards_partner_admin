import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { listAccessibleWorkspaces } from '@/modules/identity-access/application/accessible-workspaces';
import {
  AccessReviewInvariantError,
  decideAccessReviewItem,
} from '@/modules/identity-access';

const decisionSchema = z.object({
  decision: z.enum(['retain', 'revoke_requested', 'change_requested']),
  reason: z.string().trim().min(1).max(1000).nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: {
    params: Promise<{
      organizationId: string;
      reviewId: string;
      itemId: string;
    }>;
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
  const { organizationId, reviewId, itemId } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (
    ![organizationId, reviewId, itemId, idempotencyKey].every(
      (value) => z.uuid().safeParse(value).success
    )
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const parsed = decisionSchema.safeParse(
    await request.json().catch(() => null)
  );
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
    const result = await decideAccessReviewItem(db, {
      userId: session.user.id,
      organizationId,
      organizationType: workspace.type,
      reviewId,
      itemId,
      ...parsed.data,
      idempotencyKey: idempotencyKey!,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result);
  } catch (error) {
    const forbidden =
      error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict =
      error instanceof AccessReviewInvariantError
      || (error instanceof Error && error.name.startsWith('Idempotency'));
    return NextResponse.json(
      {
        error: forbidden
          ? 'request_access_denied'
          : conflict
            ? 'access_review_conflict'
            : 'internal_error',
      },
      { status: forbidden ? 403 : conflict ? 409 : 500 }
    );
  }
}
