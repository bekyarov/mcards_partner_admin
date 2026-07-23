import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createPartnerOrganization,
  loadPlatformOrganizations,
  OrganizationInvariantError,
} from '@/modules/organizations';
import { attemptInvitationDelivery } from '@/modules/identity-access/application/invitations/attempt-invitation-delivery';
import { getInvitationTokenService } from '@/platform/security/invitation-token-config';

const createSchema = z.object({
  name: z.string().trim().min(1).max(200),
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100).optional(),
  ownerEmail: z.email().max(320),
  legalName: z.string().trim().max(200).nullable().optional(),
  supportEmail: z.union([z.email().max(320), z.literal(''), z.null()]).optional(),
  billingEmail: z.union([z.email().max(320), z.literal(''), z.null()]).optional(),
  timeZone: z.string().trim().min(1).max(64).default('UTC'),
  defaultCurrency: z.string().regex(/^[A-Z]{3}$/).default('USD'),
});

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try {
    const organizations = await loadPlatformOrganizations(db, {
      userId: session.user.id,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    return NextResponse.json({ organizations }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    const forbidden = error instanceof Error && error.name === 'RequestAccessDeniedError';
    return NextResponse.json({ error: forbidden ? 'request_access_denied' : 'internal_error' }, { status: forbidden ? 403 : 500 });
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'invalid_origin' }, { status: 403 });
  }
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const idempotencyKey = request.headers.get('idempotency-key');
  if (!z.uuid().safeParse(idempotencyKey).success) {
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
    const result = await createPartnerOrganization(db, {
      userId: session.user.id,
      ...parsed.data,
      idempotencyKey: idempotencyKey!,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    const initialOwnerInvitationId =
      'initialOwnerInvitationId' in result
        ? result.initialOwnerInvitationId
        : null;
    const delivery = initialOwnerInvitationId
      ? await attemptInvitationDelivery(
          db,
          getInvitationTokenService(),
          [initialOwnerInvitationId]
        )
      : { status: 'queued' as const };
    return NextResponse.json(
      { ...result, deliveryStatus: delivery.status },
      { status: 201 }
    );
  } catch (error) {
    const forbidden = error instanceof Error && error.name === 'RequestAccessDeniedError';
    const conflict =
      error instanceof OrganizationInvariantError ||
      (error instanceof Error && error.name.startsWith('Idempotency'));
    return NextResponse.json(
      { error: forbidden ? 'request_access_denied' : conflict ? 'organization_conflict' : 'internal_error' },
      { status: forbidden ? 403 : conflict ? 409 : 500 }
    );
  }
}
