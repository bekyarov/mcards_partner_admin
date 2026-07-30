import {
  and,
  asc,
  eq,
  isNull,
} from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import type { SiteType } from '../domain/site-document';
import {
  routeClaimEvents,
  routeClaims,
  sites,
} from '../infrastructure/db/schema';
import {
  SiteInvariantError,
  sitePermissionFor,
} from './sites';
import { enqueueSiteResolutionInvalidation } from './publication';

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

const routeCooldownDays = 30;

export function normalizePlatformRouteSlug(value: string) {
  const normalized = value.trim().toLowerCase();
  if (
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized) ||
    normalized.length < 3 ||
    normalized.length > 80
  ) {
    throw new SiteInvariantError(
      'Route slugs use 3–80 lowercase letters, numbers, and single hyphens',
      'site_route_slug_invalid'
    );
  }
  if (reservedSlugs.has(normalized)) {
    throw new SiteInvariantError(
      'This route slug is reserved by the platform',
      'site_route_slug_reserved'
    );
  }
  return normalized;
}

export function platformRoutePath(slug: string) {
  return `/networks/${normalizePlatformRouteSlug(slug)}`;
}

function serializeClaim(claim: typeof routeClaims.$inferSelect) {
  return {
    id: claim.id,
    siteId: claim.siteId,
    claimType: claim.claimType,
    path: claim.normalizedPath,
    isPrimary: claim.isPrimary,
    redirectToClaimId: claim.redirectToClaimId,
    claimedAt: claim.claimedAt.toISOString(),
    releasedAt: claim.releasedAt?.toISOString() ?? null,
    cooldownUntil: claim.cooldownUntil?.toISOString() ?? null,
  };
}

async function assertSite(
  transaction: Parameters<
    Parameters<Database['transaction']>[0]
  >[0],
  input: {
    siteId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
  }
) {
  const rows = await transaction
    .select()
    .from(sites)
    .where(
      and(
        eq(sites.id, input.siteId),
        eq(sites.ownerOrganizationId, input.ownerOrganizationId),
        eq(sites.siteType, input.siteType)
      )
    )
    .limit(1)
    .for('update');
  if (!rows[0]) {
    throw new SiteInvariantError('The site was not found', 'site_not_found');
  }
  return rows[0];
}

export async function listSiteRouteClaims(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'read'),
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      await assertSite(transaction, input);
      const claims = await transaction
        .select()
        .from(routeClaims)
        .where(eq(routeClaims.siteId, input.siteId))
        .orderBy(asc(routeClaims.claimedAt));
      return claims.map(serializeClaim);
    }
  );
}

export async function claimSitePlatformRoute(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    slug: string;
    confirmPublishedRouteChange?: boolean;
    requestId: string;
  }
) {
  const normalizedPath = platformRoutePath(input.slug);
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'routes'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const site = await assertSite(transaction, input);
      const existingPathRows = await transaction
        .select()
        .from(routeClaims)
        .where(eq(routeClaims.normalizedPath, normalizedPath))
        .limit(1)
        .for('update');
      const existingPath = existingPathRows[0];
      if (
        existingPath &&
        existingPath.siteId === site.id &&
        existingPath.isPrimary &&
        existingPath.releasedAt === null
      ) {
        return serializeClaim(existingPath);
      }
      const now = new Date();
      if (
        existingPath &&
        (existingPath.releasedAt === null ||
          !existingPath.cooldownUntil ||
          existingPath.cooldownUntil > now)
      ) {
        throw new SiteInvariantError(
          'The platform route is already reserved',
          'site_route_unavailable'
        );
      }
      const currentRows = await transaction
        .select()
        .from(routeClaims)
        .where(
          and(
            eq(routeClaims.siteId, site.id),
            eq(routeClaims.isPrimary, true),
            isNull(routeClaims.releasedAt)
          )
        )
        .limit(1)
        .for('update');
      const current = currentRows[0];
      if (
        current &&
        site.publishedVersionId &&
        !input.confirmPublishedRouteChange
      ) {
        throw new SiteInvariantError(
          'Changing a published site route requires confirmation',
          'site_route_change_confirmation_required'
        );
      }
      const newClaimId = existingPath?.id ?? crypto.randomUUID();
      if (current) {
        await transaction
          .update(routeClaims)
          .set({
            isPrimary: false,
          })
          .where(eq(routeClaims.id, current.id));
      }
      let created: typeof routeClaims.$inferSelect;
      if (existingPath) {
        const reused = await transaction
          .update(routeClaims)
          .set({
            siteId: site.id,
            claimType: 'primary',
            isPrimary: true,
            redirectToClaimId: null,
            claimedAt: now,
            claimedByUserId: input.userId,
            releasedAt: null,
            cooldownUntil: null,
          })
          .where(eq(routeClaims.id, existingPath.id))
          .returning();
        created = reused[0]!;
      } else {
        const inserted = await transaction
          .insert(routeClaims)
          .values({
            id: newClaimId,
            siteId: site.id,
            claimType: 'primary',
            normalizedPath,
            isPrimary: true,
            claimedAt: now,
            claimedByUserId: input.userId,
          })
          .returning();
        created = inserted[0]!;
      }
      if (current) {
        await transaction
          .update(routeClaims)
          .set({
            claimType: 'alias',
            redirectToClaimId: created.id,
          })
          .where(eq(routeClaims.id, current.id));
        await transaction.insert(routeClaimEvents).values({
          routeClaimId: current.id,
          eventType: 'converted_to_alias',
          actorUserId: input.userId,
          metadata: {
            redirectToClaimId: created.id,
            newPath: normalizedPath,
          },
          occurredAt: now,
        });
      }
      await transaction.insert(routeClaimEvents).values({
        routeClaimId: created.id,
        eventType: existingPath ? 'reassigned_after_cooldown' : 'claimed',
        actorUserId: input.userId,
        metadata: {
          path: normalizedPath,
          previousPrimaryClaimId: current?.id ?? null,
        },
        occurredAt: now,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'route_claim',
        targetId: created.id,
        action: current ? 'site.route_changed' : 'site.route_claimed',
        requestId: input.requestId,
        beforeMetadata: current
          ? { claimId: current.id, path: current.normalizedPath }
          : null,
        afterMetadata: { path: normalizedPath, siteId: site.id },
      });
      await enqueueSiteResolutionInvalidation(transaction, {
        siteId: site.id,
        ownerOrganizationId: input.ownerOrganizationId,
        reason: 'route',
        changeId: `${created.id}:${created.claimedAt.toISOString()}`,
      });
      return serializeClaim(created);
    }
  );
}

export async function releaseSitePlatformRoute(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    claimId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'routes'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await assertSite(transaction, input);
      const rows = await transaction
        .select()
        .from(routeClaims)
        .where(
          and(
            eq(routeClaims.id, input.claimId),
            eq(routeClaims.siteId, input.siteId),
            isNull(routeClaims.releasedAt)
          )
        )
        .limit(1)
        .for('update');
      const claim = rows[0];
      if (!claim) {
        throw new SiteInvariantError(
          'The platform route was not found',
          'site_route_not_found'
        );
      }
      const releasedAt = new Date();
      const cooldownUntil = new Date(
        releasedAt.valueOf() + routeCooldownDays * 24 * 60 * 60 * 1_000
      );
      const released = await transaction
        .update(routeClaims)
        .set({
          claimType: 'tombstone',
          isPrimary: false,
          redirectToClaimId: null,
          releasedAt,
          cooldownUntil,
        })
        .where(eq(routeClaims.id, claim.id))
        .returning();
      await transaction.insert(routeClaimEvents).values({
        routeClaimId: claim.id,
        eventType: 'released',
        actorUserId: input.userId,
        metadata: {
          path: claim.normalizedPath,
          cooldownUntil: cooldownUntil.toISOString(),
        },
        occurredAt: releasedAt,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'route_claim',
        targetId: claim.id,
        action: 'site.route_released',
        requestId: input.requestId,
        beforeMetadata: { path: claim.normalizedPath },
        afterMetadata: { cooldownUntil: cooldownUntil.toISOString() },
      });
      await enqueueSiteResolutionInvalidation(transaction, {
        siteId: input.siteId,
        ownerOrganizationId: input.ownerOrganizationId,
        reason: 'route',
        changeId: `${claim.id}:${releasedAt.toISOString()}`,
      });
      return serializeClaim(released[0]!);
    }
  );
}
