import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  OrganizationInvariantError,
  resolveTransferReconciliation,
} from '@/modules/organizations';

const requestSchema = z.object({
  reason: z.string().trim().min(1).max(2_000),
  evidenceReference: z.string().trim().min(1).max(500),
});

const componentSchema = z.enum([
  'entitlements',
  'mappings',
  'marketer_relationships',
  'webhooks',
  'provider_credentials',
  'published_configuration',
  'jobs',
  'launch_state',
]);

export async function PATCH(
  request: Request,
  context: {
    params: Promise<{ transferId: string; component: string }>;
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
  const { transferId, component } = await context.params;
  const idempotencyKey = request.headers.get('idempotency-key');
  const parsedComponent = componentSchema.safeParse(component);
  const parsedBody = requestSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (
    !z.uuid().safeParse(transferId).success
    || !z.uuid().safeParse(idempotencyKey).success
    || !parsedComponent.success
    || !parsedBody.success
  ) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  try {
    const result = await resolveTransferReconciliation(db, {
      userId: session.user.id,
      transferId,
      component: parsedComponent.data,
      ...parsedBody.data,
      idempotencyKey: idempotencyKey!,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json(result);
  } catch (error) {
    const forbidden =
      error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict =
      error instanceof OrganizationInvariantError
      || (error instanceof Error && error.name.startsWith('Idempotency'));
    return NextResponse.json(
      {
        error: forbidden
          ? 'request_access_denied'
          : conflict
            ? 'transfer_reconciliation_conflict'
            : 'internal_error',
      },
      { status: forbidden ? 403 : conflict ? 409 : 500 }
    );
  }
}
