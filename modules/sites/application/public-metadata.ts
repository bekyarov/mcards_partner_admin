import type { PublishedSiteBundle } from '../domain/compiler';

function escapeXml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function siteSitemapXml(
  bundle: PublishedSiteBundle,
  canonicalOrigin: string,
  basePath = ''
) {
  const urls = bundle.metadataManifest.sitemapPaths
    .map(
      (path) =>
        `  <url><loc>${escapeXml(
          `${canonicalOrigin}${basePath}${path === '/' ? '' : path}`
        )}</loc></url>`
    )
    .join('\n');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    '</urlset>',
  ].join('\n');
}

export function siteRobotsText(
  canonicalOrigin: string,
  sitemapPath: string
) {
  return [
    'User-agent: *',
    'Allow: /',
    `Sitemap: ${canonicalOrigin}${sitemapPath}`,
    '',
  ].join('\n');
}
