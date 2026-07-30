import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  configurationAssetPurposes,
  loadConfigurationAssets,
  stageConfigurationAsset,
} from '@/modules/integrations-mcards';

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { distributorId } = await context.params;
  if (!z.uuid().safeParse(distributorId).success) {
    throw new ApiError('invalid_request', 'Distributor ID is invalid', 400);
  }
  return NextResponse.json(
    await loadConfigurationAssets(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      requestId: requestIdFor(request),
    }),
    { headers: { 'cache-control': 'no-store' } }
  );
});

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { distributorId } = await context.params;
  if (!z.uuid().safeParse(distributorId).success) {
    throw new ApiError('invalid_request', 'Distributor ID is invalid', 400);
  }
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > 16 * 1024 * 1024) {
    throw new ApiError('payload_too_large', 'Asset upload is too large', 413);
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  const purpose = form?.get('purpose');
  const parsedPurpose = z.enum(configurationAssetPurposes).safeParse(purpose);
  if (!(file instanceof File) || !parsedPurpose.success) {
    throw new ApiError('invalid_request', 'A valid asset file and purpose are required', 400);
  }
  const result = await stageConfigurationAsset(db, {
    userId: session.user.id,
    distributorOrganizationId: distributorId,
    purpose: parsedPurpose.data,
    fileName: file.name,
    contentType: file.type,
    bytes: new Uint8Array(await file.arrayBuffer()),
    requestId: requestIdFor(request),
  });
  return NextResponse.json(result, {
    status: 201,
    headers: { 'cache-control': 'no-store' },
  });
});
