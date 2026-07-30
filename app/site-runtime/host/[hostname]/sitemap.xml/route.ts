import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { siteSitemapXml } from '@/modules/sites/application/public-metadata';
import { resolvePublicSiteByHostname } from '@/modules/sites/application/public-resolution';

export async function GET(
  _request: Request,
  context: { params: Promise<{ hostname: string }> }
) {
  const { hostname } = await context.params;
  const incoming = (await headers()).get('host')?.split(':')[0]?.toLowerCase();
  if (incoming !== hostname.toLowerCase()) {
    return new NextResponse('Not found', { status: 404 });
  }
  const resolution = await resolvePublicSiteByHostname(db, {
    hostname,
    pathname: '/',
  });
  if (resolution.kind !== 'page') {
    return new NextResponse('Not found', { status: 404 });
  }
  return new NextResponse(
    siteSitemapXml(resolution.bundle, `https://${hostname}`),
    {
      headers: {
        'content-type': 'application/xml; charset=utf-8',
        'cache-control': 'public, max-age=0, s-maxage=60',
      },
    }
  );
}
