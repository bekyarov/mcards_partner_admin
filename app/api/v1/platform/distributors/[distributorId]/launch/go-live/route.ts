import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { goLiveDistributor } from '@/modules/integrations-mcards';
import {
  idempotencyKey,
  integrationErrorResponse,
  rejectInvalidOrigin,
} from '../../../../mcards/route-support';

const schema = z.object({ mappingSetId: z.uuid() });

export async function POST(
  request: Request,
  context: { params: Promise<{ distributorId: string }> }
) {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const { distributorId } = await context.params;
  const key = idempotencyKey(request);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!key || !z.uuid().safeParse(distributorId).success || !parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  try {
    const result = await goLiveDistributor(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      mappingSetId: parsed.data.mappingSetId,
      idempotencyKey: key,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result);
  } catch (error) {
    return integrationErrorResponse(error);
  }
}
