import { and, desc, eq, gt, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { users } from '@/lib/db/schema/auth';
import {
  organizationRelationships,
  organizations,
} from '@/modules/organizations/infrastructure/db/schema';
import type { OrganizationType } from '@/modules/organizations/domain/organization';
import {
  effectiveMembershipStatusAt,
  type AccessScopeType,
  type EffectiveMembershipStatus,
  type MembershipStatus,
} from '../domain/access';
import { effectiveInvitationStatus } from '../domain/invitation';
import {
  invitationBatches,
  invitationScopeDistributors,
  invitations,
} from '../infrastructure/db/invitation-schema';
import {
  membershipAccessScopes,
  accessReviewItems,
  accessReviews,
  membershipRoles,
  membershipScopeDistributors,
  organizationMemberships,
  roleTemplates,
} from '../infrastructure/db/schema';
import { withAuthorizedRequest } from './request-context';

export type ManagedMembership = {
  kind: 'membership';
  id: string;
  userId: string;
  name: string | null;
  email: string;
  status: EffectiveMembershipStatus;
  lifecycleStatus: MembershipStatus;
  validFrom: string;
  validUntil: string | null;
  roleTemplateIds: string[];
  roleTemplateKeys: string[];
  roleNames: string[];
  accessScopeType: AccessScopeType | null;
  distributorOrganizationIds: string[];
};

export type ManagedInvitation = {
  kind: 'invitation';
  id: string;
  batchId: string | null;
  email: string;
  status: 'pending' | 'revoked' | 'expired';
  expiresAt: string;
  roleTemplateId: string;
  roleTemplateKey: string;
  roleName: string;
  accessScopeType: AccessScopeType;
  distributorOrganizationIds: string[];
};

export type OrganizationUserManagementModel = {
  currentUserId: string;
  organization: { id: string; type: OrganizationType; name: string };
  memberships: ManagedMembership[];
  invitations: ManagedInvitation[];
  assignableRoles: Array<{
    id: string;
    key: string;
    name: string;
    description: string | null;
    assignabilityRank: number;
  }>;
  governedDistributors: Array<{ id: string; name: string }>;
  recentBatches: Array<{
    id: string;
    status: string;
    requestedByName: string | null;
    requestedByEmail: string;
    totalRows: number;
    createdCount: number;
    skippedCount: number;
    failedCount: number;
    createdAt: string;
  }>;
  accessReview: {
    generatedAt: string;
    counts: Record<EffectiveMembershipStatus, number>;
    activeOwnerCount: number;
    findings: Array<{
      key: 'owner_coverage' | 'expiring_soon' | 'suspended_access' | 'broad_partner_scope';
      severity: 'info' | 'warning' | 'critical';
      count: number;
      detail: string;
    }>;
    cycles: Array<{
      id: string;
      status: string;
      openedAt: string;
      dueAt: string;
      completedAt: string | null;
      pendingCount: number;
      changeCount: number;
    }>;
  };
  permissions: {
    canInvite: boolean;
    canManage: boolean;
    canAssignOwner: boolean;
  };
};

export async function loadOrganizationUserManagement(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    organizationType: OrganizationType;
    requestId: string;
  }
): Promise<OrganizationUserManagementModel> {
  const permissionPrefix = `${input.organizationType}.members`;

  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: `${permissionPrefix}.read`,
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      const grants = [
        context.directAccess,
        context.inheritedAccess,
        context.platformAccess,
      ].filter((grant) => grant !== null);
      const allPermissionKeys = new Set(
        grants.flatMap((grant) => grant.permissionKeys)
      );
      const canInvite = allPermissionKeys.has(`${permissionPrefix}.invite`);
      const canManage = allPermissionKeys.has(`${permissionPrefix}.manage`);
      const canAssignOwner = allPermissionKeys.has(
        `${permissionPrefix}.assign_owner`
      );
      const assignmentCeiling = Math.max(
        0,
        ...grants
          .filter(
            (grant) =>
              grant.permissionKeys.includes(`${permissionPrefix}.manage`) ||
              grant.permissionKeys.includes(`${permissionPrefix}.assign_owner`)
          )
          .map((grant) => grant.maxAssignabilityRank)
      );

      const membershipRows = await transaction
        .select({
          id: organizationMemberships.id,
          userId: organizationMemberships.userId,
          name: users.name,
          email: users.email,
          status: organizationMemberships.status,
          validFrom: organizationMemberships.validFrom,
          validUntil: organizationMemberships.validUntil,
          roleTemplateId: roleTemplates.id,
          roleTemplateKey: roleTemplates.key,
          roleName: roleTemplates.name,
          accessScopeType: membershipAccessScopes.scopeType,
        })
        .from(organizationMemberships)
        .innerJoin(users, eq(users.id, organizationMemberships.userId))
        .leftJoin(
          membershipRoles,
          eq(membershipRoles.membershipId, organizationMemberships.id)
        )
        .leftJoin(
          roleTemplates,
          eq(roleTemplates.id, membershipRoles.roleTemplateId)
        )
        .leftJoin(
          membershipAccessScopes,
          eq(
            membershipAccessScopes.membershipId,
            organizationMemberships.id
          )
        )
        .where(
          and(
            eq(organizationMemberships.organizationId, input.organizationId)
          )
        );

      const membershipIds = [
        ...new Set(membershipRows.map(({ id }) => id)),
      ];
      const membershipDistributorRows =
        membershipIds.length === 0
          ? []
          : await transaction
              .select({
                membershipId: membershipScopeDistributors.membershipId,
                distributorOrganizationId:
                  membershipScopeDistributors.distributorOrganizationId,
              })
              .from(membershipScopeDistributors)
              .where(
                inArray(
                  membershipScopeDistributors.membershipId,
                  membershipIds
                )
              );

      const now = new Date();
      const membershipMap = new Map<string, ManagedMembership>();
      for (const row of membershipRows) {
        const current = membershipMap.get(row.id) ?? {
          kind: 'membership' as const,
          id: row.id,
          userId: row.userId,
          name: row.name,
          email: row.email,
          status: effectiveMembershipStatusAt(row, now),
          lifecycleStatus: row.status,
          validFrom: row.validFrom.toISOString(),
          validUntil: row.validUntil?.toISOString() ?? null,
          roleTemplateIds: [],
          roleTemplateKeys: [],
          roleNames: [],
          accessScopeType: row.accessScopeType,
          distributorOrganizationIds: [],
        };
        if (row.roleTemplateId && !current.roleTemplateIds.includes(row.roleTemplateId)) {
          current.roleTemplateIds.push(row.roleTemplateId);
          current.roleTemplateKeys.push(row.roleTemplateKey!);
          current.roleNames.push(row.roleName!);
        }
        membershipMap.set(row.id, current);
      }
      for (const selected of membershipDistributorRows) {
        membershipMap
          .get(selected.membershipId)
          ?.distributorOrganizationIds.push(
            selected.distributorOrganizationId
          );
      }

      const invitationRows = await transaction
        .select({
          id: invitations.id,
          batchId: invitations.batchId,
          email: invitations.normalizedEmail,
          status: invitations.status,
          expiresAt: invitations.expiresAt,
          roleTemplateId: invitations.roleTemplateId,
          roleTemplateKey: roleTemplates.key,
          roleName: roleTemplates.name,
          accessScopeType: invitations.accessScopeType,
        })
        .from(invitations)
        .innerJoin(
          roleTemplates,
          eq(roleTemplates.id, invitations.roleTemplateId)
        )
        .where(
          and(
            eq(invitations.organizationId, input.organizationId),
            ne(invitations.status, 'accepted')
          )
        );
      const invitationIds = invitationRows.map(({ id }) => id);
      const invitationDistributorRows =
        invitationIds.length === 0
          ? []
          : await transaction
              .select({
                invitationId: invitationScopeDistributors.invitationId,
                distributorOrganizationId:
                  invitationScopeDistributors.distributorOrganizationId,
              })
              .from(invitationScopeDistributors)
              .where(
                inArray(
                  invitationScopeDistributors.invitationId,
                  invitationIds
                )
              );

      const invitationDistributors = new Map<string, string[]>();
      for (const row of invitationDistributorRows) {
        const current = invitationDistributors.get(row.invitationId) ?? [];
        current.push(row.distributorOrganizationId);
        invitationDistributors.set(row.invitationId, current);
      }
      const managedInvitations: ManagedInvitation[] = invitationRows.map(
        (row) => ({
          kind: 'invitation',
          id: row.id,
          batchId: row.batchId,
          email: row.email,
          status: effectiveInvitationStatus(row, now) as ManagedInvitation['status'],
          expiresAt: row.expiresAt.toISOString(),
          roleTemplateId: row.roleTemplateId,
          roleTemplateKey: row.roleTemplateKey,
          roleName: row.roleName,
          accessScopeType: row.accessScopeType,
          distributorOrganizationIds:
            invitationDistributors.get(row.id) ?? [],
        })
      );

      const assignableRoleRows = await transaction
        .select({
          id: roleTemplates.id,
          key: roleTemplates.key,
          name: roleTemplates.name,
          description: roleTemplates.description,
          assignabilityRank: roleTemplates.assignabilityRank,
        })
        .from(roleTemplates)
        .where(
          and(
            eq(roleTemplates.scopeType, input.organizationType),
            isNull(roleTemplates.ownerOrganizationId),
            isNull(roleTemplates.archivedAt),
            lte(roleTemplates.assignabilityRank, assignmentCeiling)
          )
        );
      const assignableRoles = assignableRoleRows.filter(
        ({ key }) => canAssignOwner || !key.endsWith('_owner')
      );

      const governedDistributors =
        input.organizationType === 'partner'
          ? await transaction
              .select({ id: organizations.id, name: organizations.name })
              .from(organizationRelationships)
              .innerJoin(
                organizations,
                eq(
                  organizations.id,
                  organizationRelationships.childOrganizationId
                )
              )
              .where(
                and(
                  eq(
                    organizationRelationships.parentOrganizationId,
                    input.organizationId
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
              )
          : [];

      const recentBatchRows = await transaction
        .select({
          id: invitationBatches.id,
          status: invitationBatches.status,
          requestedByName: users.name,
          requestedByEmail: users.email,
          totalRows: invitationBatches.totalRows,
          createdCount: invitationBatches.createdCount,
          skippedCount: invitationBatches.skippedCount,
          failedCount: invitationBatches.failedCount,
          createdAt: invitationBatches.createdAt,
        })
        .from(invitationBatches)
        .innerJoin(users, eq(users.id, invitationBatches.requestedByUserId))
        .where(
          eq(invitationBatches.organizationId, input.organizationId)
        )
        .orderBy(sql`${invitationBatches.createdAt} desc`)
        .limit(10);

      const managedMemberships = [...membershipMap.values()];
      const reviewRows = await transaction
        .select({
          id: accessReviews.id,
          status: accessReviews.status,
          openedAt: accessReviews.openedAt,
          dueAt: accessReviews.dueAt,
          completedAt: accessReviews.completedAt,
          itemDecision: accessReviewItems.decision,
        })
        .from(accessReviews)
        .leftJoin(
          accessReviewItems,
          eq(accessReviewItems.reviewId, accessReviews.id)
        )
        .where(eq(accessReviews.organizationId, input.organizationId))
        .orderBy(desc(accessReviews.openedAt))
        .limit(200);
      const reviewCycles = new Map<
        string,
        OrganizationUserManagementModel['accessReview']['cycles'][number]
      >();
      for (const review of reviewRows) {
        const cycle = reviewCycles.get(review.id) ?? {
          id: review.id,
          status: review.status,
          openedAt: review.openedAt.toISOString(),
          dueAt: review.dueAt.toISOString(),
          completedAt: review.completedAt?.toISOString() ?? null,
          pendingCount: 0,
          changeCount: 0,
        };
        if (review.itemDecision === 'pending') cycle.pendingCount += 1;
        if (
          review.itemDecision === 'revoke_requested'
          || review.itemDecision === 'change_requested'
        ) {
          cycle.changeCount += 1;
        }
        reviewCycles.set(review.id, cycle);
      }
      const counts = Object.fromEntries(
        ['scheduled', 'active', 'suspended', 'expired', 'ended'].map((status) => [
          status,
          managedMemberships.filter((membership) => membership.status === status)
            .length,
        ])
      ) as Record<EffectiveMembershipStatus, number>;
      const ownerRoleKey = `${input.organizationType}_owner`;
      const activeOwnerCount = managedMemberships.filter(
        (membership) =>
          membership.status === 'active' &&
          membership.roleTemplateKeys.includes(ownerRoleKey)
      ).length;
      const expiringSoonCount = managedMemberships.filter((membership) => {
        if (membership.status !== 'active' || !membership.validUntil) return false;
        const remaining = new Date(membership.validUntil).getTime() - now.getTime();
        return remaining > 0 && remaining <= 30 * 24 * 60 * 60 * 1_000;
      }).length;
      const broadPartnerScopeCount = managedMemberships.filter(
        (membership) =>
          membership.status === 'active' &&
          membership.accessScopeType === 'all_governed' &&
          !membership.roleTemplateKeys.includes(ownerRoleKey)
      ).length;
      const findings: OrganizationUserManagementModel['accessReview']['findings'] = [];
      if (activeOwnerCount <= 1) {
        findings.push({
          key: 'owner_coverage',
          severity: activeOwnerCount === 0 ? 'critical' : 'warning',
          count: activeOwnerCount,
          detail:
            activeOwnerCount === 0
              ? 'No active owner is currently effective.'
              : 'Only one active owner is available; designate a recovery owner.',
        });
      }
      if (expiringSoonCount > 0) {
        findings.push({
          key: 'expiring_soon',
          severity: 'warning',
          count: expiringSoonCount,
          detail: 'Memberships expire within the next 30 days.',
        });
      }
      if (counts.suspended > 0) {
        findings.push({
          key: 'suspended_access',
          severity: 'info',
          count: counts.suspended,
          detail: 'Suspended memberships should be reactivated or ended after review.',
        });
      }
      if (broadPartnerScopeCount > 0) {
        findings.push({
          key: 'broad_partner_scope',
          severity: 'info',
          count: broadPartnerScopeCount,
          detail: 'Non-owner memberships can reach every governed Distributor.',
        });
      }

      return {
        currentUserId: input.userId,
        organization: context.selectedOrganization,
        memberships: managedMemberships,
        invitations: managedInvitations,
        assignableRoles,
        governedDistributors,
        recentBatches: recentBatchRows.map((batch) => ({
          ...batch,
          createdAt: batch.createdAt.toISOString(),
        })),
        accessReview: {
          generatedAt: now.toISOString(),
          counts,
          activeOwnerCount,
          findings,
          cycles: [...reviewCycles.values()].slice(0, 10),
        },
        permissions: { canInvite, canManage, canAssignOwner },
      };
    }
  );
}
