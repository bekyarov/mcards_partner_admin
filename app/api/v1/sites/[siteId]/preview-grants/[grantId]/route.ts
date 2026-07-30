import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  createPublicSiteBindingResolver,
  resolveSitePreviewGrant,
  revokeSitePreviewGrant,
  siteTypes,
} from '@/modules/sites';
import {
  sitePreviewBasePath,
  sitePreviewPageCookieNames,
} from '@/modules/sites/application/preview-cookie';

const scopeSchema = z.object({
  organizationId: z.uuid(),
  siteType: z.enum(siteTypes),
});

function parseScope(request: Request) {
  const url = new URL(request.url);
  return scopeSchema.safeParse({
    organizationId: url.searchParams.get('organizationId'),
    siteType: url.searchParams.get('siteType'),
  });
}

export const GET = apiHandler(async (request, context) => {
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId, grantId } = await context.params;
  const parsed = parseScope(request);
  const token = request.headers.get('preview-token');
  if (
    !z.uuid().safeParse(siteId).success ||
    !z.uuid().safeParse(grantId).success ||
    !z.string().min(32).max(200).safeParse(token).success ||
    !parsed.success
  ) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Preview request is invalid', 400);
  }
  const preview = await resolveSitePreviewGrant(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    siteId,
    grantId,
    token: token!,
    bindingResolver: createPublicSiteBindingResolver(),
    requestId: requestIdFor(request),
  });
  const response = NextResponse.json(preview, {
    headers: {
      'cache-control': 'private, no-store',
      'x-robots-tag': preview.directives.robots,
      vary: 'Cookie, Preview-Token',
    },
  });
  response.cookies.set('site_preview_token', token!, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: `/api/v1/sites/${siteId}/preview-assets`,
    expires: new Date(preview.grant.expiresAt),
  });
  const previewPagePath = sitePreviewBasePath(siteId, grantId);
  const previewCookies = sitePreviewPageCookieNames(grantId);
  response.cookies.set(previewCookies.token, token!, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: previewPagePath,
    expires: new Date(preview.grant.expiresAt),
  });
  response.cookies.set(
    previewCookies.organizationId,
    parsed.data.organizationId,
    {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production',
      path: previewPagePath,
      expires: new Date(preview.grant.expiresAt),
    }
  );
  response.cookies.set(previewCookies.siteType, parsed.data.siteType, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: previewPagePath,
    expires: new Date(preview.grant.expiresAt),
  });
  return response;
});

export const DELETE = apiHandler(async (request, context) => {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    throw new ApiError('invalid_origin', 'Request origin is invalid', 403);
  }
  const session = await getSession();
  if (!session) throw ApiError.unauthorized();
  const { siteId, grantId } = await context.params;
  const parsed = scopeSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (
    !z.uuid().safeParse(siteId).success ||
    !z.uuid().safeParse(grantId).success ||
    !parsed.success
  ) {
    if (!parsed.success) throw ApiError.validation(parsed.error);
    throw new ApiError('invalid_request', 'Preview request is invalid', 400);
  }
  const result = await revokeSitePreviewGrant(db, {
    userId: session.user.id,
    ownerOrganizationId: parsed.data.organizationId,
    siteType: parsed.data.siteType,
    siteId,
    grantId,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(result, {
    headers: { 'cache-control': 'no-store' },
  });
});
