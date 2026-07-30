import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { unstable_cache } from 'next/cache';
import {
  PublicSite,
} from '@/components/sites/public-site';
import { db } from '@/lib/db';
import { resolvePublicSiteByPlatformPath } from '@/modules/sites/application/public-resolution';

const resolve = (pathname: string) =>
  unstable_cache(
    () => resolvePublicSiteByPlatformPath(db, { pathname }),
    ['site-public-platform', pathname],
    {
      revalidate: 60,
      tags: ['sites-public-resolution'],
    }
  )();

function queryString(
  searchParams: Record<string, string | string[] | undefined>
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (Array.isArray(value)) {
      value.forEach((item) => query.append(key, item));
    } else if (value !== undefined) {
      query.set(key, value);
    }
  }
  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
}

export async function publicSiteMetadata(pathname: string): Promise<Metadata> {
  const resolution = await resolve(pathname);
  if (resolution.kind !== 'page') {
    return { robots: { index: false, follow: false } };
  }
  const socialImage =
    resolution.page.metadata.socialImage ??
    resolution.bundle.metadataManifest.defaultSocialImage;
  return {
    title: resolution.page.metadata.title,
    description:
      resolution.page.metadata.description ||
      resolution.bundle.metadataManifest.defaultDescription,
    robots: resolution.page.metadata.indexable
      ? { index: true, follow: true }
      : { index: false, follow: false },
    alternates: {
      canonical: `${resolution.canonicalBasePath}${
        resolution.pagePath === '/' ? '' : resolution.pagePath
      }`,
    },
    openGraph: {
      title: resolution.page.metadata.title,
      description: resolution.page.metadata.description,
      type: 'website',
      ...(socialImage
        ? {
            images: [
              {
                url: `/api/v1/public/site-assets/${socialImage.assetId}`,
                alt: socialImage.decorative ? '' : socialImage.alt,
              },
            ],
          }
        : {}),
    },
  };
}

export async function PublicSitePage({
  pathname,
  searchParams,
}: {
  pathname: string;
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const resolution = await resolve(pathname);
  if (resolution.kind === 'redirect') {
    redirect(
      `${resolution.destinationPath}${queryString(searchParams)}`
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
      basePath={resolution.canonicalBasePath}
    />
  );
}
