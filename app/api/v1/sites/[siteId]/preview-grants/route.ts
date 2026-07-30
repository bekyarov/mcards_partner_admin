import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { createSitePreviewGrant, siteTypes } from '@/modules/sites';
import {
  sitePreviewBasePath,
  sitePreviewPageCookieNames,
} from '@/modules/sites/application/preview-cookie';

const bodySchema = z
  .object({
    organizationId: z.uuid(),
    siteType: z.enum(siteTypes),
    expectedDraftRevision: z.number().int().positive(),
    lifetimeMinutes: z.number().int().min(5).max(60).optional(),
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
    throw new ApiError('invalid_request', 'Site ID is invalid', 400);
  }
  const grant = await createSitePreviewGrant(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    siteId,
    expectedDraftRevision: parsed.data.expectedDraftRevision,
    lifetimeMinutes: parsed.data.lifetimeMinutes,
    requestId: requestIdFor(request),
  });
  const previewPath = sitePreviewBasePath(siteId, grant.id);
  const response = NextResponse.json(
    {
      ...grant,
      previewUrl: previewPath,
    },
    {
      status: 201,
      headers: {
        'cache-control': 'no-store',
        pragma: 'no-cache',
      },
    }
  );
  const expires = new Date(grant.expiresAt);
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: process.env.NODE_ENV === 'production',
    expires,
  };
  response.cookies.set('site_preview_token', grant.token, {
    ...cookieOptions,
    path: `/api/v1/sites/${siteId}/preview-assets`,
  });
  const previewCookies = sitePreviewPageCookieNames(grant.id);
  response.cookies.set(previewCookies.token, grant.token, {
    ...cookieOptions,
    path: previewPath,
  });
  response.cookies.set(
    previewCookies.organizationId,
    parsed.data.organizationId,
    {
      ...cookieOptions,
      path: previewPath,
    }
  );
  response.cookies.set(previewCookies.siteType, parsed.data.siteType, {
    ...cookieOptions,
    path: previewPath,
  });
  return response;
});
