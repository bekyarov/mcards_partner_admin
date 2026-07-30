import { and, eq, isNull } from 'drizzle-orm';
import type { DatabaseTransaction } from '@/lib/db';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import {
  routeClaimEvents,
  routeClaims,
} from '../infrastructure/db/schema';
import { SiteInvariantError } from './sites';

const reservedSlugs = new Set([
  'admin',
  'api',
  'auth',
  'app',
  'assets',
  'health',
  'internal',
  'login',
  'preview',
  'sign-up',
  'signup',
  'static',
  'support',
]);

function defaultSiteSlug(organizationSlug: string, organizationId: string) {
  if (
    organizationSlug.length >= 3 &&
    organizationSlug.length <= 80 &&
    !reservedSlugs.has(organizationSlug)
  ) {
    return organizationSlug;
  }
  const suffix = organizationId.slice(0, 8).toLowerCase();
  const prefix = organizationSlug.slice(0, 70).replace(/-+$/g, '') || 'site';
  return `${prefix}-${suffix}`;
}

export async function ensureDefaultSitePlatformRoute(
  transaction: DatabaseTransaction,
  input: {
    siteId: string;
    ownerOrganizationId: string;
    userId: string;
    now: Date;
  }
) {
  const organizationRows = await transaction
    .select({ slug: organizations.slug })
    .from(organizations)
    .where(eq(organizations.id, input.ownerOrganizationId))
    .limit(1);
  const organization = organizationRows[0];
  if (!organization) {
    throw new SiteInvariantError(
      'The site owner was not found',
      'site_owner_not_found'
    );
  }
  const slug = defaultSiteSlug(organization.slug, input.ownerOrganizationId);
  const path = `/networks/${slug}`;
  const primaryRows = await transaction
    .select({ id: routeClaims.id, path: routeClaims.normalizedPath })
    .from(routeClaims)
    .where(
      and(
        eq(routeClaims.siteId, input.siteId),
        eq(routeClaims.isPrimary, true),
        isNull(routeClaims.releasedAt)
      )
    )
    .limit(1)
    .for('update');
  const primary = primaryRows[0];
  if (primary?.path === path) return { ...primary, slug };
  const legacyDefaultPath =
    `/networks/${input.ownerOrganizationId.toLowerCase()}`;
  if (primary && primary.path !== legacyDefaultPath) {
    return {
      ...primary,
      slug: primary.path.slice('/networks/'.length),
    };
  }

  const pathRows = await transaction
    .select({ id: routeClaims.id })
    .from(routeClaims)
    .where(eq(routeClaims.normalizedPath, path))
    .limit(1)
    .for('update');
  if (pathRows[0]) {
    throw new SiteInvariantError(
      'The default platform route is already reserved',
      'site_default_route_unavailable'
    );
  }

  if (primary) {
    await transaction
      .update(routeClaims)
      .set({ isPrimary: false })
      .where(eq(routeClaims.id, primary.id));
  }
  const createdRows = await transaction
    .insert(routeClaims)
    .values({
      siteId: input.siteId,
      claimType: 'primary',
      normalizedPath: path,
      isPrimary: true,
      claimedAt: input.now,
      claimedByUserId: input.userId,
    })
    .returning({ id: routeClaims.id, path: routeClaims.normalizedPath });
  const created = createdRows[0]!;
  if (primary) {
    await transaction
      .update(routeClaims)
      .set({
        claimType: 'alias',
        redirectToClaimId: created.id,
      })
      .where(eq(routeClaims.id, primary.id));
    await transaction.insert(routeClaimEvents).values({
      routeClaimId: primary.id,
      eventType: 'converted_to_alias',
      actorUserId: input.userId,
      metadata: {
        redirectToClaimId: created.id,
        newPath: path,
        source: 'organization_slug_backfill',
      },
      occurredAt: input.now,
    });
  }
  await transaction.insert(routeClaimEvents).values({
    routeClaimId: created.id,
    eventType: 'claimed',
    actorUserId: input.userId,
    metadata: {
      path,
      slug,
      source: primary
        ? 'organization_slug_backfill'
        : 'site_default',
    },
    occurredAt: input.now,
  });
  return { ...created, slug };
}
