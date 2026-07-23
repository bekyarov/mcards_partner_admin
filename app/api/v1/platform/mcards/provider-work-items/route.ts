import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createProviderWorkItem,
  listProviderWorkItems,
} from '@/modules/integrations-mcards';
import {
  idempotencyKey,
  integrationErrorResponse,
  rejectInvalidOrigin,
} from '../route-support';

const createSchema = z.object({
  distributorOrganizationId: z.uuid(),
  connectionId: z.uuid(),
  resourceType: z.enum(['distributor', 'distributor_card', 'currency']),
  requestedLabel: z.string().trim().min(1).max(160),
  safeInstructions: z.string().trim().max(2_000).nullable().optional(),
});

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  try {
    return NextResponse.json({
      workItems: await listProviderWorkItems(db, {
        userId: session.user.id,
        requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
      }),
    });
  } catch (error) {
    return integrationErrorResponse(error);
  }
}

export async function POST(request: Request) {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const key = idempotencyKey(request);
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!key || !parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await createProviderWorkItem(db, {
        userId: session.user.id,
        ...parsed.data,
        idempotencyKey: key,
        requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
      }),
      { status: 201 }
    );
  } catch (error) {
    return integrationErrorResponse(error);
  }
}
