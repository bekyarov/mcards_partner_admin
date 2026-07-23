import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { validateMCardsMappingSet } from '@/modules/integrations-mcards';
import {
  integrationErrorResponse,
  rejectInvalidOrigin,
} from '../../../../../mcards/route-support';

export async function POST(
  request: Request,
  context: {
    params: Promise<{ distributorId: string; mappingSetId: string }>;
  }
) {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const { distributorId, mappingSetId } = await context.params;
  if (
    !z.uuid().safeParse(distributorId).success ||
    !z.uuid().safeParse(mappingSetId).success
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  try {
    const result = await validateMCardsMappingSet(db, {
      userId: session.user.id,
      mappingSetId,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result);
  } catch (error) {
    return integrationErrorResponse(error);
  }
}
