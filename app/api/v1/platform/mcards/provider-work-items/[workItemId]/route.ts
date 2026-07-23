import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { transitionProviderWorkItem } from '@/modules/integrations-mcards';
import {
  idempotencyKey,
  integrationErrorResponse,
  rejectInvalidOrigin,
} from '../../route-support';

const schema = z.object({
  status: z.enum([
    'in_progress',
    'blocked',
    'completed',
    'cancelled',
  ]),
  providerExternalId: z.uuid().nullable().optional(),
  evidenceReference: z.string().trim().max(500).nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workItemId: string }> }
) {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const key = idempotencyKey(request);
  const { workItemId } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!key || !z.uuid().safeParse(workItemId).success || !parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await transitionProviderWorkItem(db, {
        userId: session.user.id,
        workItemId,
        ...parsed.data,
        idempotencyKey: key,
        requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
      })
    );
  } catch (error) {
    return integrationErrorResponse(error);
  }
}
