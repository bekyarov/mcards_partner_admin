import { and, eq, gt, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import type { DatabaseExecutor } from '@/lib/db';
import { OrganizationInvariantError } from '../../domain/organization';
import {
  organizationRelationships,
  organizations,
} from './schema';

function effectiveInstant(at?: Date): Date | SQL {
  return at ?? sql`current_timestamp`;
}

export function currentGovernancePredicate(
  distributorOrganizationId: string,
  at?: Date
) {
  const instant = effectiveInstant(at);

  return and(
    eq(organizationRelationships.type, 'governs'),
    eq(organizationRelationships.status, 'active'),
    eq(
      organizationRelationships.childOrganizationId,
      distributorOrganizationId
    ),
    lte(organizationRelationships.validFrom, instant),
    or(
      isNull(organizationRelationships.validUntil),
      gt(organizationRelationships.validUntil, instant)
    )
  );
}

export async function findCurrentGoverningPartner(
  database: DatabaseExecutor,
  distributorOrganizationId: string,
  at?: Date
) {
  const rows = await database
    .select({
      relationshipId: organizationRelationships.id,
      partnerOrganizationId: organizations.id,
      partnerName: organizations.name,
      validFrom: organizationRelationships.validFrom,
      validUntil: organizationRelationships.validUntil,
    })
    .from(organizationRelationships)
    .innerJoin(
      organizations,
      eq(organizations.id, organizationRelationships.parentOrganizationId)
    )
    .where(
      and(
        currentGovernancePredicate(distributorOrganizationId, at),
        eq(organizations.type, 'partner'),
        eq(organizations.status, 'active')
      )
    )
    .limit(2);

  if (rows.length > 1) {
    throw new OrganizationInvariantError(
      `Distributor ${distributorOrganizationId} has overlapping current governance`
    );
  }

  return rows[0] ?? null;
}
