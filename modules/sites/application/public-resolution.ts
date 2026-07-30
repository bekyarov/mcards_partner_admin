import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  supportsCompiledBundle,
  type PublishedSiteBundle,
} from '../domain/compiler';
import {
  customDomains,
  routeClaims,
  sites,
  siteVersions,
} from '../infrastructure/db/schema';
import { isNormaSitesPublicRuntimeEnabled } from './rollout';

export type PublicSiteResolution =
  | { kind: 'unknown' }
  | { kind: 'unpublished' }
  | { kind: 'unsupported' }
  | {
      kind: 'redirect';
      destinationPath: string;
      permanent: true;
    }
  | {
      kind: 'page';
      bundle: PublishedSiteBundle;
      page: PublishedSiteBundle['pagesByPath'][string];
      pagePath: string;
      canonicalBasePath: string;
    }
  | {
      kind: 'page_not_found';
      bundle: PublishedSiteBundle;
      canonicalBasePath: string;
    };

export type PublicHostResolution =
  | Exclude<PublicSiteResolution, { kind: 'redirect' }>
  | {
      kind: 'redirect';
      destinationUrl: string;
      permanent: true;
    };

function normalizedRequestPath(pathname: string) {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const normalized = decoded.replace(/\/{2,}/g, '/');
  if (
    normalized.length > 2_048 ||
    !normalized.startsWith('/') ||
    normalized.includes('\\') ||
    normalized.includes('\0')
  ) {
    return null;
  }
  return normalized.length > 1 && normalized.endsWith('/')
    ? normalized.slice(0, -1)
    : normalized;
}

export async function resolvePublicSiteByHostname(
  database: Database,
  input: { hostname: string; pathname: string }
): Promise<PublicHostResolution> {
  const hostname = input.hostname.trim().toLowerCase().replace(/\.$/, '');
  const pathname = normalizedRequestPath(input.pathname);
  if (
    !pathname ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(
      hostname
    )
  ) {
    return { kind: 'unknown' };
  }
  return database.transaction(
    async (transaction) => {
      const domainRows = await transaction
        .select()
        .from(customDomains)
        .where(
          and(
            eq(customDomains.hostname, hostname),
            eq(customDomains.status, 'active')
          )
        )
        .limit(1);
      const domain = domainRows[0];
      if (!domain) return { kind: 'unknown' } as const;
      if (
        !isNormaSitesPublicRuntimeEnabled(domain.ownerOrganizationId)
      ) {
        return { kind: 'unknown' } as const;
      }
      if (!domain.isPrimary) {
        const primaryRows = await transaction
          .select({ hostname: customDomains.hostname })
          .from(customDomains)
          .where(
            and(
              eq(customDomains.siteId, domain.siteId),
              eq(customDomains.status, 'active'),
              eq(customDomains.isPrimary, true)
            )
          )
          .limit(1);
        if (primaryRows[0]) {
          return {
            kind: 'redirect',
            destinationUrl: `https://${primaryRows[0].hostname}${pathname}`,
            permanent: true,
          } as const;
        }
      }
      await transaction.execute(sql`
        select set_config('app.public_site_id', ${domain.siteId}, true)
      `);
      const publishedRows = await transaction
        .select({ bundle: siteVersions.bundle })
        .from(sites)
        .innerJoin(
          siteVersions,
          eq(siteVersions.id, sites.publishedVersionId)
        )
        .where(
          and(
            eq(sites.id, domain.siteId),
            eq(sites.status, 'active')
          )
        )
        .limit(1);
      const published = publishedRows[0];
      if (!published) return { kind: 'unpublished' } as const;
      if (!supportsCompiledBundle(published.bundle)) {
        return { kind: 'unsupported' } as const;
      }
      const page = published.bundle.pagesByPath[pathname];
      if (!page) {
        return {
          kind: 'page_not_found',
          bundle: published.bundle,
          canonicalBasePath: '',
        } as const;
      }
      return {
        kind: 'page',
        bundle: published.bundle,
        page,
        pagePath: pathname,
        canonicalBasePath: '',
      } as const;
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' }
  );
}

function routeRoot(pathname: string) {
  const match = pathname.match(/^\/networks\/([a-z0-9]+(?:-[a-z0-9]+)*)/);
  if (!match) return null;
  const root = `/networks/${match[1]}`;
  if (pathname !== root && !pathname.startsWith(`${root}/`)) return null;
  return root;
}

function pagePathFor(pathname: string, root: string) {
  const remainder = pathname.slice(root.length);
  return remainder || '/';
}

export async function resolvePublicSiteByPlatformPath(
  database: Database,
  input: { pathname: string }
): Promise<PublicSiteResolution> {
  const pathname = normalizedRequestPath(input.pathname);
  if (!pathname) return { kind: 'unknown' };
  const root = routeRoot(pathname);
  if (!root) return { kind: 'unknown' };

  return database.transaction(
    async (transaction) => {
      const claimRows = await transaction
        .select()
        .from(routeClaims)
        .where(
          and(
            eq(routeClaims.normalizedPath, root),
            sql`${routeClaims.releasedAt} is null`
          )
        )
        .limit(1);
      const claim = claimRows[0];
      if (!claim) return { kind: 'unknown' } as const;

      if (claim.claimType === 'alias') {
        if (!claim.redirectToClaimId) return { kind: 'unknown' } as const;
        const targetRows = await transaction
          .select({
            id: routeClaims.id,
            normalizedPath: routeClaims.normalizedPath,
            siteId: routeClaims.siteId,
            isPrimary: routeClaims.isPrimary,
          })
          .from(routeClaims)
          .where(
            and(
              eq(routeClaims.id, claim.redirectToClaimId),
              eq(routeClaims.siteId, claim.siteId),
              sql`${routeClaims.releasedAt} is null`
            )
          )
          .limit(1);
        const target = targetRows[0];
        if (!target?.isPrimary) return { kind: 'unknown' } as const;
        await transaction.execute(sql`
          select set_config('app.public_site_id', ${target.siteId}, true)
        `);
        const targetSiteRows = await transaction
          .select({ ownerOrganizationId: sites.ownerOrganizationId })
          .from(sites)
          .where(eq(sites.id, target.siteId))
          .limit(1);
        if (
          !targetSiteRows[0] ||
          !isNormaSitesPublicRuntimeEnabled(
            targetSiteRows[0].ownerOrganizationId
          )
        ) {
          return { kind: 'unknown' } as const;
        }
        return {
          kind: 'redirect',
          destinationPath: `${target.normalizedPath}${pagePathFor(
            pathname,
            root
          ) === '/'
            ? ''
            : pagePathFor(pathname, root)}`,
          permanent: true,
        } as const;
      }
      if (!claim.isPrimary || claim.claimType !== 'primary') {
        return { kind: 'unknown' } as const;
      }

      await transaction.execute(sql`
        select set_config('app.public_site_id', ${claim.siteId}, true)
      `);
      const publishedRows = await transaction
        .select({
          bundle: siteVersions.bundle,
          ownerOrganizationId: sites.ownerOrganizationId,
        })
        .from(sites)
        .innerJoin(
          siteVersions,
          eq(siteVersions.id, sites.publishedVersionId)
        )
        .where(
          and(
            eq(sites.id, claim.siteId),
            eq(sites.status, 'active')
          )
        )
        .limit(1);
      const published = publishedRows[0];
      if (!published) return { kind: 'unpublished' } as const;
      if (
        !isNormaSitesPublicRuntimeEnabled(
          published.ownerOrganizationId
        )
      ) {
        return { kind: 'unknown' } as const;
      }
      if (!supportsCompiledBundle(published.bundle)) {
        return { kind: 'unsupported' } as const;
      }
      const pagePath = pagePathFor(pathname, root);
      const page = published.bundle.pagesByPath[pagePath];
      if (!page) {
        return {
          kind: 'page_not_found',
          bundle: published.bundle,
          canonicalBasePath: root,
        } as const;
      }
      return {
        kind: 'page',
        bundle: published.bundle,
        page,
        pagePath,
        canonicalBasePath: root,
      } as const;
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' }
  );
}
