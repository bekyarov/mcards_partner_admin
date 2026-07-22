import { and, eq, gt, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import type { DatabaseExecutor } from '@/lib/db';
import {
  organizationRelationships,
  organizations,
} from '@/modules/organizations/infrastructure/db/schema';

export async function areCurrentGovernedDistributors(
  database: DatabaseExecutor,
  partnerOrganizationId: string,
  distributorOrganizationIds: readonly string[]
) {
  if (distributorOrganizationIds.length === 0) return false;

  const rows = await database
    .select({ id: organizations.id })
    .from(organizationRelationships)
    .innerJoin(
      organizations,
      eq(organizations.id, organizationRelationships.childOrganizationId)
    )
    .where(
      and(
        eq(
          organizationRelationships.parentOrganizationId,
          partnerOrganizationId
        ),
        eq(organizationRelationships.type, 'governs'),
        eq(organizationRelationships.status, 'active'),
        lte(organizationRelationships.validFrom, sql`current_timestamp`),
        or(
          isNull(organizationRelationships.validUntil),
          gt(organizationRelationships.validUntil, sql`current_timestamp`)
        ),
        eq(organizations.type, 'distributor'),
        eq(organizations.status, 'active'),
        inArray(organizations.id, [...distributorOrganizationIds])
      )
    );

  const expected = new Set(distributorOrganizationIds);
  return rows.length === expected.size && rows.every(({ id }) => expected.has(id));
}
