import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createMCardsMappingSet,
  providerUuidSchema,
} from '@/modules/integrations-mcards';
import {
  idempotencyKey,
  integrationErrorResponse,
  rejectInvalidOrigin,
} from '../../../mcards/route-support';

const createSchema = z.object({
  connectionId: z.uuid(),
  associationConfirmed: z.boolean(),
  resources: z
    .array(
      z.object({
        resourceType: z.enum([
          'distributor',
          'marketer',
          'distributor_card',
          'currency',
          'currency_provider',
          'gateway',
        ]),
        externalId: providerUuidSchema,
        isPrimary: z.boolean().optional(),
        label: z.string().trim().max(160).nullable().optional(),
      })
    )
    .min(1)
    .max(50),
});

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
  const key = idempotencyKey(request);
  const { distributorId } = await context.params;
  if (!key || !z.uuid().safeParse(distributorId).success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_request', issues: parsed.error.issues },
      { status: 400 }
    );
  }
  try {
    const result = await createMCardsMappingSet(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      ...parsed.data,
      idempotencyKey: key,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return integrationErrorResponse(error);
  }
}
