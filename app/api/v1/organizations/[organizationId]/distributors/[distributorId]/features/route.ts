import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  loadAgencyFeaturePolicies,
  setAgencyFeatureAllowSet,
} from '@/modules/program-config';

const featureKeySchema = z
  .string()
  .max(120)
  .regex(/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/);

const bodySchema = z
  .object({
    allowedFeatureKeys: z.array(featureKeySchema).max(100),
    surfaces: z
      .array(z.enum(['operational_module', 'cardholder_app']))
      .min(1)
      .max(2),
    transferBehavior: z
      .enum([
        'retain',
        'revoke',
        'inherit_from_target',
        'requires_review',
      ])
      .default('revoke'),
    reason: z.string().trim().min(3).max(2_000),
    expectedRevisions: z
      .record(featureKeySchema, z.number().int().nonnegative())
      .optional(),
    confirmedRevokedFeatureKeys: z.array(featureKeySchema).max(100).default([]),
  })
  .strict();

async function routeIdentity(
  context: { params: Promise<Record<string, string>> }
) {
  const { organizationId, distributorId } = await context.params;
  if (
    !z.uuid().safeParse(organizationId).success ||
    !z.uuid().safeParse(distributorId).success
  ) {
    throw new ApiError('invalid_request', 'Organization ID is invalid', 400);
  }
  return { organizationId, distributorId };
}

export const GET = apiHandler(async (_request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { organizationId, distributorId } = await routeIdentity(context);
  const result = await loadAgencyFeaturePolicies(db, {
    userId: session.user.id,
    partnerOrganizationId: organizationId,
    distributorOrganizationId: distributorId,
    requestId: requestIdFor(_request),
  });
  return NextResponse.json(result, {
    headers: { 'cache-control': 'private, no-store' },
  });
});

export const PATCH = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { organizationId, distributorId } = await routeIdentity(context);
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  const idempotencyKey = request.headers.get('idempotency-key');
  if (!idempotencyKey || idempotencyKey.length > 200) {
    throw new ApiError(
      'idempotency_key_required',
      'Idempotency-Key is required',
      400
    );
  }
  const result = await setAgencyFeatureAllowSet(db, {
    userId: session.user.id,
    partnerOrganizationId: organizationId,
    distributorOrganizationId: distributorId,
    ...parsed.data,
    idempotencyKey,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(result, {
    headers: { 'cache-control': 'no-store' },
  });
});
