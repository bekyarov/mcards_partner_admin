import { and, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  organizationRelationships,
  organizations,
} from '@/modules/organizations/infrastructure/db/schema';
import type { OrganizationType } from '@/modules/organizations/domain/organization';
import type { AccessPath } from '../domain/access';
import { resolveRequestContextInTransaction } from './request-context';
import {
  loadMembershipAuthorizationGrant,
  findCurrentPlatformMembership,
  loadPlatformAuthorizationGrant,
  membershipScopeIncludesDistributor,
} from '../infrastructure/db/queries';
import {
  organizationMemberships,
  supportElevationRequests,
} from '../infrastructure/db/schema';

export type AccessibleWorkspace = {
  organizationId: string;
  type: OrganizationType;
  name: string;
  accessPaths: AccessPath[];
  roleTemplateKeys: string[];
  permissionKeys: string[];
  governingPartnerOrganizationId: string | null;
};

export async function listAccessibleWorkspaces(
  database: Database,
  userId: string
): Promise<AccessibleWorkspace[]> {
  return database.transaction(
    async (transaction) => {
      await transaction.execute(sql`
        select
          set_config('app.user_id', ${userId}, true),
          set_config('app.selected_organization_id', '', true)
      `);
      const directMemberships = await transaction
        .select({
          membershipId: organizationMemberships.id,
          organizationId: organizations.id,
          organizationType: organizations.type,
        })
        .from(organizationMemberships)
        .innerJoin(
          organizations,
          eq(organizations.id, organizationMemberships.organizationId)
        )
        .where(
          and(
            eq(organizationMemberships.userId, userId),
            eq(organizationMemberships.status, 'active'),
            eq(organizations.status, 'active'),
            lte(organizationMemberships.validFrom, sql`current_timestamp`),
            or(
              isNull(organizationMemberships.validUntil),
              gt(organizationMemberships.validUntil, sql`current_timestamp`)
            )
          )
        );

      const candidateOrganizationIds = new Set(
        directMemberships.map(({ organizationId }) => organizationId)
      );

      const platformMembership = await findCurrentPlatformMembership(
        transaction,
        userId
      );
      if (platformMembership) {
        const platformGrant = await loadPlatformAuthorizationGrant(
          transaction,
          platformMembership.membershipId
        );
        if (
          platformGrant.permissionKeys.some(
            (key) =>
              key === 'partner.organization.read' ||
              key === 'distributor.organization.read'
          )
        ) {
          const activeOrganizations = await transaction
            .select({ id: organizations.id })
            .from(organizations)
            .where(eq(organizations.status, 'active'));
          for (const organization of activeOrganizations) {
            candidateOrganizationIds.add(organization.id);
          }
        }
        const elevatedOrganizations = await transaction
          .select({ id: supportElevationRequests.organizationId })
          .from(supportElevationRequests)
          .innerJoin(
            organizations,
            eq(organizations.id, supportElevationRequests.organizationId)
          )
          .where(
            and(
              eq(supportElevationRequests.requesterUserId, userId),
              eq(supportElevationRequests.status, 'approved'),
              gt(supportElevationRequests.expiresAt, sql`current_timestamp`),
              eq(organizations.status, 'active')
            )
          );
        for (const organization of elevatedOrganizations) {
          candidateOrganizationIds.add(organization.id);
        }
      }

      for (const membership of directMemberships) {
        if (membership.organizationType !== 'partner') continue;

        const authorization = await loadMembershipAuthorizationGrant(
          transaction,
          membership.membershipId
        );
        if (
          authorization.accessScopeType !== 'all_governed' &&
          authorization.accessScopeType !== 'selected_distributors'
        ) {
          continue;
        }

        const governedDistributors = await transaction
          .select({ distributorOrganizationId: organizations.id })
          .from(organizationRelationships)
          .innerJoin(
            organizations,
            eq(organizations.id, organizationRelationships.childOrganizationId)
          )
          .where(
            and(
              eq(
                organizationRelationships.parentOrganizationId,
                membership.organizationId
              ),
              eq(organizationRelationships.type, 'governs'),
              eq(organizationRelationships.status, 'active'),
              eq(organizations.type, 'distributor'),
              eq(organizations.status, 'active'),
              lte(
                organizationRelationships.validFrom,
                sql`current_timestamp`
              ),
              or(
                isNull(organizationRelationships.validUntil),
                gt(
                  organizationRelationships.validUntil,
                  sql`current_timestamp`
                )
              )
            )
          );

        for (const governed of governedDistributors) {
          const included =
            authorization.accessScopeType === 'all_governed' ||
            (await membershipScopeIncludesDistributor(
              transaction,
              membership.membershipId,
              governed.distributorOrganizationId
            ));
          if (included) {
            candidateOrganizationIds.add(governed.distributorOrganizationId);
          }
        }
      }

      const workspaces: AccessibleWorkspace[] = [];
      for (const organizationId of candidateOrganizationIds) {
        const context = await resolveRequestContextInTransaction(transaction, {
          userId,
          selectedOrganizationId: organizationId,
        });
        const grants = [
          context.directAccess,
          context.inheritedAccess,
          context.platformAccess,
        ].filter(
          (grant) => grant !== null
        );

        workspaces.push({
          organizationId,
          type: context.selectedOrganization.type,
          name: context.selectedOrganization.name,
          accessPaths: grants.map(({ path }) => path),
          roleTemplateKeys: [
            ...new Set(grants.flatMap(({ roleTemplateKeys }) => roleTemplateKeys)),
          ].sort(),
          permissionKeys: [
            ...new Set(grants.flatMap(({ permissionKeys }) => permissionKeys)),
          ].sort(),
          governingPartnerOrganizationId:
            context.inheritedAccess?.governingPartnerOrganizationId ?? null,
        });
      }

      return workspaces.sort(
        (left, right) =>
          left.type.localeCompare(right.type) || left.name.localeCompare(right.name)
      );
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' }
  );
}

export function selectAccessibleWorkspace(
  workspaces: readonly AccessibleWorkspace[],
  input: { organizationId?: string | null; type?: OrganizationType }
) {
  const candidates = input.type
    ? workspaces.filter(({ type }) => type === input.type)
    : [...workspaces];

  return (
    candidates.find(
      ({ organizationId }) => organizationId === input.organizationId
    ) ??
    candidates[0] ??
    null
  );
}
