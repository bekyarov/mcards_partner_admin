import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { listAccessibleWorkspaces } from '@/modules/identity-access/application/accessible-workspaces';
import {
  AccessReviewInvariantError,
  loadAccessReviews,
  openAccessReview,
} from '@/modules/identity-access';

const openSchema = z.object({
  periodStartedAt: z.iso.datetime({ offset: true }).optional(),
  dueAt: z.iso.datetime({ offset: true }),
});

async function accessInput(userId: string, organizationId: string) {
  return (await listAccessibleWorkspaces(db, userId)).find(
    (workspace) => workspace.organizationId === organizationId
  );
}

export async function GET(
  request: Request,
  context: { params: Promise<{ organizationId: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const { organizationId } = await context.params;
  if (!z.uuid().safeParse(organizationId).success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const workspace = await accessInput(session.user.id, organizationId);
  if (!workspace) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  try {
    const reviews = await loadAccessReviews(db, {
      userId: session.user.id,
      organizationId,
      organizationType: workspace.type,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(
      { reviews },
      { headers: { 'cache-control': 'private, no-store' } }
    );
  } catch (error) {
    const forbidden =
      error instanceof Error && error.name === 'RequestAccessDeniedError';
    return NextResponse.json(
      { error: forbidden ? 'request_access_denied' : 'internal_error' },
      { status: forbidden ? 403 : 500 }
    );
  }
}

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
    !z.uuid().safeParse(organizationId).success
    || !z.uuid().safeParse(idempotencyKey).success
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const parsed = openSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const workspace = await accessInput(session.user.id, organizationId);
  if (!workspace) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  try {
    const result = await openAccessReview(db, {
      userId: session.user.id,
      organizationId,
      organizationType: workspace.type,
      periodStartedAt: parsed.data.periodStartedAt
        ? new Date(parsed.data.periodStartedAt)
        : new Date(Date.now() - 90 * 24 * 60 * 60 * 1_000),
      dueAt: new Date(parsed.data.dueAt),
      idempotencyKey: idempotencyKey!,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result, { status: 201 });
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
