import { and, eq, gt, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import type { DatabaseExecutor } from '@/lib/db';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import { AccessInvariantError } from '../../domain/access';
import {
  membershipAccessScopes,
  membershipRoles,
  membershipScopeDistributors,
  organizationMemberships,
  platformMembershipRoles,
  platformMemberships,
  roleTemplatePermissions,
  roleTemplates,
  supportElevationPermissions,
  supportElevationRequests,
} from './schema';

function effectiveInstant(at?: Date): Date | SQL {
  return at ?? sql`current_timestamp`;
}

export async function findCurrentPlatformMembership(
  database: DatabaseExecutor,
  userId: string,
  at?: Date
) {
  const instant = effectiveInstant(at);
  const rows = await database
    .select({ membershipId: platformMemberships.id })
    .from(platformMemberships)
    .where(
      and(
        eq(platformMemberships.userId, userId),
        eq(platformMemberships.status, 'active'),
        lte(platformMemberships.validFrom, instant),
        or(
          isNull(platformMemberships.validUntil),
          gt(platformMemberships.validUntil, instant)
        )
      )
    )
    .limit(2);
  if (rows.length > 1) {
    throw new AccessInvariantError(
      `User ${userId} has overlapping current platform memberships`
    );
  }
  return rows[0] ?? null;
}

export async function loadPlatformAuthorizationGrant(
  database: DatabaseExecutor,
  platformMembershipId: string
) {
  const [roleRows, permissionRows] = await Promise.all([
    database
      .select({
        roleTemplateId: roleTemplates.id,
        roleTemplateKey: roleTemplates.key,
        assignabilityRank: roleTemplates.assignabilityRank,
      })
      .from(platformMembershipRoles)
      .innerJoin(
        roleTemplates,
        eq(roleTemplates.id, platformMembershipRoles.roleTemplateId)
      )
      .where(
        and(
          eq(
            platformMembershipRoles.platformMembershipId,
            platformMembershipId
          ),
          eq(roleTemplates.scopeType, 'platform'),
          isNull(roleTemplates.archivedAt)
        )
      ),
    database
      .select({ permissionKey: roleTemplatePermissions.permissionKey })
      .from(platformMembershipRoles)
      .innerJoin(
        roleTemplates,
        eq(roleTemplates.id, platformMembershipRoles.roleTemplateId)
      )
      .innerJoin(
        roleTemplatePermissions,
        eq(roleTemplatePermissions.roleTemplateId, roleTemplates.id)
      )
      .where(
        and(
          eq(
            platformMembershipRoles.platformMembershipId,
            platformMembershipId
          ),
          eq(roleTemplates.scopeType, 'platform'),
          isNull(roleTemplates.archivedAt)
        )
      ),
  ]);
  return {
    roleTemplateIds: [...new Set(roleRows.map(({ roleTemplateId }) => roleTemplateId))].sort(),
    roleTemplateKeys: [...new Set(roleRows.map(({ roleTemplateKey }) => roleTemplateKey))].sort(),
    permissionKeys: [...new Set(permissionRows.map(({ permissionKey }) => permissionKey))].sort(),
    maxAssignabilityRank: roleRows.reduce(
      (maximum, { assignabilityRank }) => Math.max(maximum, assignabilityRank),
      -1
    ),
  };
}

export async function loadActiveSupportElevation(
  database: DatabaseExecutor,
  userId: string,
  organizationId: string
) {
  const rows = await database
    .select({
      requestId: supportElevationRequests.id,
      profile: supportElevationRequests.profile,
      assignabilityRank: supportElevationRequests.assignabilityRank,
      expiresAt: supportElevationRequests.expiresAt,
      permissionKey: supportElevationPermissions.permissionKey,
    })
    .from(supportElevationRequests)
    .innerJoin(
      supportElevationPermissions,
      eq(supportElevationPermissions.requestId, supportElevationRequests.id)
    )
    .where(
      and(
        eq(supportElevationRequests.requesterUserId, userId),
        eq(supportElevationRequests.organizationId, organizationId),
        eq(supportElevationRequests.status, 'approved'),
        gt(supportElevationRequests.expiresAt, sql`current_timestamp`)
      )
    );
  const requestIds = [...new Set(rows.map(({ requestId }) => requestId))];
  if (requestIds.length > 1) {
    throw new AccessInvariantError(
      `User ${userId} has overlapping support elevations for organization ${organizationId}`
    );
  }
  if (!rows[0]) return null;
  return {
    requestId: rows[0].requestId,
    profile: rows[0].profile,
    assignabilityRank: rows[0].assignabilityRank,
    expiresAt: rows[0].expiresAt!,
    permissionKeys: [...new Set(rows.map(({ permissionKey }) => permissionKey))].sort(),
  };
}

export function currentMembershipPredicate(
  userId: string,
  organizationId: string,
  at?: Date
) {
  const instant = effectiveInstant(at);

  return and(
    eq(organizationMemberships.userId, userId),
    eq(organizationMemberships.organizationId, organizationId),
    eq(organizationMemberships.status, 'active'),
    lte(organizationMemberships.validFrom, instant),
    or(
      isNull(organizationMemberships.validUntil),
      gt(organizationMemberships.validUntil, instant)
    )
  );
}

export async function findCurrentDirectMembership(
  database: DatabaseExecutor,
  userId: string,
  organizationId: string,
  at?: Date
) {
  const rows = await database
    .select({
      membershipId: organizationMemberships.id,
      userId: organizationMemberships.userId,
      organizationId: organizationMemberships.organizationId,
      organizationType: organizations.type,
      organizationStatus: organizations.status,
      validFrom: organizationMemberships.validFrom,
      validUntil: organizationMemberships.validUntil,
    })
    .from(organizationMemberships)
    .innerJoin(
      organizations,
      eq(organizations.id, organizationMemberships.organizationId)
    )
    .where(
      and(
        currentMembershipPredicate(userId, organizationId, at),
        eq(organizations.status, 'active')
      )
    )
    .limit(2);

  if (rows.length > 1) {
    throw new AccessInvariantError(
      `User ${userId} has overlapping current memberships in organization ${organizationId}`
    );
  }

  return rows[0] ?? null;
}

export async function loadMembershipAuthorizationGrant(
  database: DatabaseExecutor,
  membershipId: string
) {
  const [roleRows, permissionRows, scopeRows] = await Promise.all([
    database
      .select({
        roleTemplateId: roleTemplates.id,
        roleTemplateKey: roleTemplates.key,
        assignabilityRank: roleTemplates.assignabilityRank,
      })
      .from(membershipRoles)
      .innerJoin(
        roleTemplates,
        eq(roleTemplates.id, membershipRoles.roleTemplateId)
      )
      .where(
        and(
          eq(membershipRoles.membershipId, membershipId),
          isNull(roleTemplates.archivedAt)
        )
      ),
    database
      .select({ permissionKey: roleTemplatePermissions.permissionKey })
      .from(membershipRoles)
      .innerJoin(
        roleTemplates,
        eq(roleTemplates.id, membershipRoles.roleTemplateId)
      )
      .innerJoin(
        roleTemplatePermissions,
        eq(roleTemplatePermissions.roleTemplateId, roleTemplates.id)
      )
      .where(
        and(
          eq(membershipRoles.membershipId, membershipId),
          isNull(roleTemplates.archivedAt)
        )
      ),
    database
      .select({ scopeType: membershipAccessScopes.scopeType })
      .from(membershipAccessScopes)
      .where(eq(membershipAccessScopes.membershipId, membershipId))
      .limit(1),
  ]);

  return {
    roleTemplateIds: [...new Set(roleRows.map((row) => row.roleTemplateId))].sort(),
    roleTemplateKeys: [
      ...new Set(roleRows.map((row) => row.roleTemplateKey)),
    ].sort(),
    permissionKeys: [
      ...new Set(permissionRows.map((row) => row.permissionKey)),
    ].sort(),
    maxAssignabilityRank: roleRows.reduce(
      (maximum, row) => Math.max(maximum, row.assignabilityRank),
      -1
    ),
    accessScopeType: scopeRows[0]?.scopeType ?? null,
  };
}

export async function membershipScopeIncludesDistributor(
  database: DatabaseExecutor,
  membershipId: string,
  distributorOrganizationId: string
) {
  const rows = await database
    .select({ membershipId: membershipScopeDistributors.membershipId })
    .from(membershipScopeDistributors)
    .where(
      and(
        eq(membershipScopeDistributors.membershipId, membershipId),
        eq(
          membershipScopeDistributors.distributorOrganizationId,
          distributorOrganizationId
        )
      )
    )
    .limit(1);

  return rows.length === 1;
}
