import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { unstable_cache } from 'next/cache';
import {
  PublicSite,
} from '@/components/sites/public-site';
import { db } from '@/lib/db';
import { resolvePublicSiteByHostname } from '@/modules/sites/application/public-resolution';

type PageProps = {
  params: Promise<{ hostname: string; sitePath?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const resolve = (hostname: string, pathname: string) =>
  unstable_cache(
    () => resolvePublicSiteByHostname(db, { hostname, pathname }),
    ['site-public-host', hostname, pathname],
    {
      revalidate: 60,
      tags: ['sites-public-resolution'],
    }
  )();

function pathFor(sitePath?: string[]) {
  return sitePath?.length ? `/${sitePath.join('/')}` : '/';
}

function queryString(
  values: Record<string, string | string[] | undefined>
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
    else if (value !== undefined) params.set(key, value);
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

async function assertRewrittenHost(hostname: string) {
  const incoming = (await headers()).get('host')?.split(':')[0]?.toLowerCase();
  if (incoming !== hostname.toLowerCase()) notFound();
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { hostname, sitePath } = await params;
  await assertRewrittenHost(hostname);
  const resolution = await resolve(hostname, pathFor(sitePath));
  if (resolution.kind !== 'page') {
    return { robots: { index: false, follow: false } };
  }
  const socialImage =
    resolution.page.metadata.socialImage ??
    resolution.bundle.metadataManifest.defaultSocialImage;
  return {
    title: resolution.page.metadata.title,
    description: resolution.page.metadata.description,
    robots: resolution.page.metadata.indexable
      ? { index: true, follow: true }
      : { index: false, follow: false },
    alternates: {
      canonical: `https://${hostname}${
        resolution.pagePath === '/' ? '' : resolution.pagePath
      }`,
    },
    openGraph: {
      title: resolution.page.metadata.title,
      description:
        resolution.page.metadata.description ||
        resolution.bundle.metadataManifest.defaultDescription,
      type: 'website',
      ...(socialImage
        ? {
            images: [
              {
                url: `https://${hostname}/api/v1/public/site-assets/${socialImage.assetId}`,
                alt: socialImage.decorative ? '' : socialImage.alt,
              },
            ],
          }
        : {}),
    },
  };
}

export default async function CustomDomainSitePage({
  params,
  searchParams,
}: PageProps) {
  const { hostname, sitePath } = await params;
  await assertRewrittenHost(hostname);
  const resolution = await resolve(hostname, pathFor(sitePath));
  if (resolution.kind === 'redirect') {
    redirect(
      `${resolution.destinationUrl}${queryString(await searchParams)}`
    );
  }
  if (resolution.kind === 'unknown' || resolution.kind === 'unsupported') {
    notFound();
  }
  if (
    resolution.kind === 'unpublished' ||
    resolution.kind === 'page_not_found'
  ) {
    notFound();
  }
  return (
    <PublicSite
      bundle={resolution.bundle}
      page={resolution.page}
      basePath=""
    />
  );
}
