import { and, eq, isNull } from 'drizzle-orm';
import type { DatabaseTransaction } from '@/lib/db';
import {
  routeClaimEvents,
  routeClaims,
} from '../infrastructure/db/schema';
import { SiteInvariantError } from './sites';

export async function ensureDefaultSitePlatformRoute(
  transaction: DatabaseTransaction,
  input: {
    siteId: string;
    ownerOrganizationId: string;
    userId: string;
    now: Date;
  }
) {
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
  if (primaryRows[0]) return primaryRows[0];

  const path = `/networks/${input.ownerOrganizationId.toLowerCase()}`;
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
  await transaction.insert(routeClaimEvents).values({
    routeClaimId: created.id,
    eventType: 'claimed',
    actorUserId: input.userId,
    metadata: { path, source: 'site_default' },
    occurredAt: input.now,
  });
  return created;
}
