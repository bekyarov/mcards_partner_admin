import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  JobOperationInvariantError,
  manuallyRetryPlatformJob,
} from '@/modules/platform-operations';
import {
  idempotencyKey,
  rejectInvalidOrigin,
} from '../../../mcards/route-support';

const schema = z.object({
  additionalAttempts: z.number().int().min(1).max(10).optional(),
  reason: z.string().trim().min(8).max(1_000),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const key = idempotencyKey(request);
  const { jobId } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!key || !z.uuid().safeParse(jobId).success || !parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await manuallyRetryPlatformJob(db, {
        userId: session.user.id,
        jobId,
        ...parsed.data,
        idempotencyKey: key,
        requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
      })
    );
  } catch (error) {
    const forbidden =
      error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict =
      error instanceof JobOperationInvariantError ||
      (error instanceof Error && error.name.startsWith('Idempotency'));
    return NextResponse.json(
      {
        error: forbidden
          ? 'request_access_denied'
          : conflict
            ? 'job_operation_conflict'
            : 'internal_error',
      },
      { status: forbidden ? 403 : conflict ? 409 : 500 }
    );
  }
}
