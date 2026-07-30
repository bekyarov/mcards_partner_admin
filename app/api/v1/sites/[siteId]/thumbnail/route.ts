import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createSiteThumbnailCaptureHandler,
  loadCurrentSiteThumbnail,
  retryCurrentSiteThumbnailCapture,
  siteTypes,
} from '@/modules/sites';
import { processOutboxJobs } from '@/platform/jobs';

const bodySchema = z
  .object({
    organizationId: z.uuid(),
    siteType: z.enum(siteTypes),
    retry: z.boolean().optional(),
  })
  .strict();

export const POST = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId } = await context.params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!z.uuid().safeParse(siteId).success || !parsed.success) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'A valid site is required', 400);
  }

  const current = await loadCurrentSiteThumbnail(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    requestId: requestIdFor(request),
  });
  if (!current || current.siteId !== siteId) {
    throw new ApiError('site_not_found', 'The site was not found', 404);
  }
  if (!current.publishedVersionId) {
    return NextResponse.json(current, {
      headers: { 'cache-control': 'no-store' },
    });
  }

  if (parsed.data.retry) {
    await retryCurrentSiteThumbnailCapture(db, {
      userId: session.user.id,
      ownerOrganizationId: parsed.data.organizationId,
      siteId,
      siteType: parsed.data.siteType,
      requestId: requestIdFor(request),
    });
  }

  await processOutboxJobs(db, {
    workerId: `site-thumbnail:${session.user.id}:${crypto.randomUUID()}`,
    handlers: new Map([
      [
        'sites.thumbnail.capture',
        createSiteThumbnailCaptureHandler(db),
      ],
    ]),
    aggregateIds: [current.publishedVersionId],
    limit: 1,
  });
  const refreshed = await loadCurrentSiteThumbnail(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    requestId: crypto.randomUUID(),
  });
  return NextResponse.json(refreshed, {
    headers: { 'cache-control': 'no-store' },
  });
});
