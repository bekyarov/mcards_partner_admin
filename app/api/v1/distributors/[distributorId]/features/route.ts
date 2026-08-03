import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  loadDistributorAppMarketplace,
  saveDistributorAppMarketplace,
} from '@/modules/program-config';

const moduleSchema = z
  .object({
    key: z
      .string()
      .max(120)
      .regex(/^app\.[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/),
    installState: z.enum(['available', 'preinstalled']),
    order: z.number().int().min(0).max(1_000),
  })
  .strict();

const bodySchema = z
  .object({
    expectedRevision: z.number().int().nonnegative(),
    homeTitle: z.string().trim().min(1).max(120),
    supportUrl: z.url().startsWith('https://').max(2_048).optional(),
    modules: z.array(moduleSchema).max(40),
  })
  .strict();

async function distributorIdFor(
  context: { params: Promise<Record<string, string>> }
) {
  const { distributorId } = await context.params;
  if (!z.uuid().safeParse(distributorId).success) {
    throw new ApiError('invalid_request', 'Distributor ID is invalid', 400);
  }
  return distributorId;
}

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const distributorOrganizationId = await distributorIdFor(context);
  const result = await loadDistributorAppMarketplace(db, {
    userId: session.user.id,
    distributorOrganizationId,
    requestId: requestIdFor(request),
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
  const distributorOrganizationId = await distributorIdFor(context);
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  const result = await saveDistributorAppMarketplace(db, {
    userId: session.user.id,
    distributorOrganizationId,
    ...parsed.data,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(result, {
    headers: { 'cache-control': 'no-store' },
  });
});
