import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { siteSitemapXml } from '@/modules/sites/application/public-metadata';
import { resolvePublicSiteByPlatformPath } from '@/modules/sites/application/public-resolution';

export async function GET(
  request: Request,
  context: { params: Promise<{ distributor: string }> }
) {
  const { distributor } = await context.params;
  const basePath = `/networks/${distributor}`;
  const resolution = await resolvePublicSiteByPlatformPath(db, {
    pathname: basePath,
  });
  if (resolution.kind !== 'page') {
    return new NextResponse('Not found', { status: 404 });
  }
  return new NextResponse(
    siteSitemapXml(
      resolution.bundle,
      new URL(request.url).origin,
      basePath
    ),
    {
      headers: {
        'content-type': 'application/xml; charset=utf-8',
        'cache-control': 'public, max-age=0, s-maxage=60',
      },
    }
  );
}
