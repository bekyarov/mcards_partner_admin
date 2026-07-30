import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  configurationKinds,
  saveConfigurationDraft,
} from '@/modules/program-config';

const bodySchema = z.object({
  schemaVersion: z.number().int().positive(),
  expectedRevision: z.number().int().nonnegative(),
  document: z.unknown(),
}).strict();

export const PUT = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { distributorId, kind } = await context.params;
  const parsedKind = z.enum(configurationKinds).safeParse(kind);
  if (
    !z.uuid().safeParse(distributorId).success
    || !parsedKind.success
  ) {
    throw new ApiError('invalid_request', 'Configuration route is invalid', 400);
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw ApiError.validation(parsed.error);
  return NextResponse.json(
    await saveConfigurationDraft(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      kind: parsedKind.data,
      requestId: requestIdFor(request),
      ...parsed.data,
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});
