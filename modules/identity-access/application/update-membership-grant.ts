import { and, eq, gt, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import type { OrganizationType } from '@/modules/organizations/domain/organization';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import { enqueueOutboxJob } from '@/platform/jobs';
import type { AccessScopeType } from '../domain/access';
import {
  authorizePermission,
  type AuthorizationDecision,
} from '../domain/authorization';
import { isInvitationScopeShapeValid } from '../domain/invitation';
import { areCurrentGovernedDistributors } from '../infrastructure/db/governance-scope';
import {
  membershipAccessScopes,
  membershipRoles,
  membershipScopeDistributors,
  organizationMemberships,
  roleTemplates,
} from '../infrastructure/db/schema';
import {
  applyAuthorizationDecisionToTransaction,
  withAuthorizedRequest,
} from './request-context';
import { MembershipManagementError } from './manage-membership';

export async function updateMembershipGrant(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    organizationType: OrganizationType;
    membershipId: string;
    roleTemplateIds: readonly string[];
    accessScopeType: AccessScopeType;
    distributorOrganizationIds: readonly string[];
    idempotencyKey: string;
    requestId: string;
  }
) {
  const roleTemplateIds = [...new Set(input.roleTemplateIds)];
  const distributorOrganizationIds = [
    ...new Set(input.distributorOrganizationIds),
  ];
  if (
    roleTemplateIds.length === 0 ||
    roleTemplateIds.length > 10 ||
    !isInvitationScopeShapeValid({
      type: input.accessScopeType,
      distributorOrganizationIds,
    })
  ) {
    throw new MembershipManagementError('Membership grant is malformed');
  }

  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: `${input.organizationType}.members.manage`,
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== input.organizationType) {
        throw new MembershipManagementError();
      }
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.organizationId,
        operation: 'membership.grant.update',
        key: input.idempotencyKey,
        request: {
          membershipId: input.membershipId,
          roleTemplateIds: [...roleTemplateIds].sort(),
          accessScopeType: input.accessScopeType,
          distributorOrganizationIds: [...distributorOrganizationIds].sort(),
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') throw new MembershipManagementError();
        return {
          membershipId: input.membershipId,
          roleTemplateIds,
          accessScopeType: input.accessScopeType,
          distributorOrganizationIds,
        };
      }

      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${input.organizationId}, 0))`
      );
      const memberships = await transaction
        .select({
          id: organizationMemberships.id,
          status: organizationMemberships.status,
          validUntil: organizationMemberships.validUntil,
        })
        .from(organizationMemberships)
        .where(
          and(
            eq(organizationMemberships.id, input.membershipId),
            eq(organizationMemberships.organizationId, input.organizationId),
            ne(organizationMemberships.status, 'ended'),
            lte(organizationMemberships.validFrom, sql`current_timestamp`),
            or(
              isNull(organizationMemberships.validUntil),
              gt(organizationMemberships.validUntil, sql`current_timestamp`)
            )
          )
        )
        .limit(1)
        .for('update');
      const membership = memberships[0];
      if (!membership) throw new MembershipManagementError();

      const requestedRoles = await transaction
        .select({
          id: roleTemplates.id,
          key: roleTemplates.key,
          rank: roleTemplates.assignabilityRank,
          scopeType: roleTemplates.scopeType,
          ownerOrganizationId: roleTemplates.ownerOrganizationId,
        })
        .from(roleTemplates)
        .where(
          and(
            inArray(roleTemplates.id, roleTemplateIds),
            isNull(roleTemplates.archivedAt)
          )
        );
      if (
        requestedRoles.length !== roleTemplateIds.length ||
        requestedRoles.some(
          (role) =>
            role.scopeType !== input.organizationType ||
            role.ownerOrganizationId !== null
        )
      ) {
        throw new MembershipManagementError('Role is not assignable');
      }

      const currentRoles = await transaction
        .select({ id: roleTemplates.id, key: roleTemplates.key })
        .from(membershipRoles)
        .innerJoin(roleTemplates, eq(roleTemplates.id, membershipRoles.roleTemplateId))
        .where(eq(membershipRoles.membershipId, membership.id));
      const ownerRoleKey = `${input.organizationType}_owner`;
      const currentlyOwner = currentRoles.some(({ key }) => key === ownerRoleKey);
      const willBeOwner = requestedRoles.some(({ key }) => key === ownerRoleKey);
      if (willBeOwner && membership.validUntil !== null) {
        throw new MembershipManagementError(
          'Owner roles require a non-expiring membership'
        );
      }
      let effectiveDecision: AuthorizationDecision = decision;
      if (currentlyOwner || willBeOwner) {
        effectiveDecision = authorizePermission(
          context,
          `${input.organizationType}.members.assign_owner`
        );
        await applyAuthorizationDecisionToTransaction(
          transaction,
          effectiveDecision
        );
      }
      if (
        requestedRoles.some(
          ({ rank }) => rank > effectiveDecision.assignabilityRank
        )
      ) {
        throw new MembershipManagementError(
          'Role exceeds the requester privilege ceiling'
        );
      }
      if (
        input.organizationType === 'distributor' &&
        input.accessScopeType !== 'organization_only'
      ) {
        throw new MembershipManagementError(
          'Distributor membership scope must be organization-only'
        );
      }
      if (willBeOwner && input.organizationType === 'partner' && input.accessScopeType !== 'all_governed') {
        throw new MembershipManagementError(
          'Partner owners must include all governed Distributors'
        );
      }
      if (
        input.accessScopeType === 'selected_distributors' &&
        !(await areCurrentGovernedDistributors(
          transaction,
          input.organizationId,
          distributorOrganizationIds
        ))
      ) {
        throw new MembershipManagementError(
          'Selected Distributor scope is no longer valid'
        );
      }
      if (currentlyOwner && !willBeOwner && membership.status === 'active') {
        await requireAnotherActiveOwner(
          transaction,
          input.organizationId,
          membership.id,
          ownerRoleKey
        );
      }

      const currentScopes = await transaction
        .select({ scopeType: membershipAccessScopes.scopeType })
        .from(membershipAccessScopes)
        .where(eq(membershipAccessScopes.membershipId, membership.id))
        .limit(1);
      const currentDistributors = await transaction
        .select({ id: membershipScopeDistributors.distributorOrganizationId })
        .from(membershipScopeDistributors)
        .where(eq(membershipScopeDistributors.membershipId, membership.id));

      await transaction
        .delete(membershipScopeDistributors)
        .where(eq(membershipScopeDistributors.membershipId, membership.id));
      const currentRoleIds = new Set(currentRoles.map(({ id }) => id));
      const requestedRoleIds = new Set(roleTemplateIds);
      const addedRoleIds = roleTemplateIds.filter(
        (roleTemplateId) => !currentRoleIds.has(roleTemplateId)
      );
      const removedRoleIds = currentRoles
        .map(({ id }) => id)
        .filter((roleTemplateId) => !requestedRoleIds.has(roleTemplateId));
      if (addedRoleIds.length > 0) {
        await transaction.insert(membershipRoles).values(
          addedRoleIds.map((roleTemplateId) => ({
            membershipId: membership.id,
            roleTemplateId,
            grantedByUserId: input.userId,
          }))
        );
      }
      if (removedRoleIds.length > 0) {
        await transaction
          .delete(membershipRoles)
          .where(
            and(
              eq(membershipRoles.membershipId, membership.id),
              inArray(membershipRoles.roleTemplateId, removedRoleIds)
            )
          );
      }
      await transaction
        .insert(membershipAccessScopes)
        .values({
          membershipId: membership.id,
          scopeType: input.accessScopeType,
          grantedByUserId: input.userId,
        })
        .onConflictDoUpdate({
          target: membershipAccessScopes.membershipId,
          set: {
            scopeType: input.accessScopeType,
            grantedByUserId: input.userId,
            grantedAt: sql`current_timestamp`,
          },
        });
      if (input.accessScopeType === 'selected_distributors') {
        await transaction.insert(membershipScopeDistributors).values(
          distributorOrganizationIds.map((distributorOrganizationId) => ({
            membershipId: membership.id,
            distributorOrganizationId,
          }))
        );
      }

      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, effectiveDecision),
        selectedOrganizationId: input.organizationId,
        targetType: 'membership',
        targetId: membership.id,
        action: 'membership.grant_changed',
        requestId: input.requestId,
        beforeMetadata: {
          roleTemplateIds: currentRoles.map(({ id }) => id).sort(),
          accessScopeType: currentScopes[0]?.scopeType ?? null,
          distributorOrganizationIds: currentDistributors
            .map(({ id }) => id)
            .sort(),
        },
        afterMetadata: {
          roleTemplateIds: [...roleTemplateIds].sort(),
          accessScopeType: input.accessScopeType,
          distributorOrganizationIds: [...distributorOrganizationIds].sort(),
        },
      });
      await enqueueOutboxJob(transaction, {
        type: 'identity.membership.grant_changed',
        schemaVersion: 1,
        aggregateType: 'membership',
        aggregateId: membership.id,
        organizationId: input.organizationId,
        payload: { membershipId: membership.id },
        idempotencyKey: `membership:${membership.id}:grant:${claim.requestHash}`,
      });
      const response = {
        membershipId: membership.id,
        roleTemplateIds,
        accessScopeType: input.accessScopeType,
        distributorOrganizationIds,
      };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'membership',
        resourceId: membership.id,
      });
      return response;
    }
  );
}

async function requireAnotherActiveOwner(
  transaction: DatabaseTransaction,
  organizationId: string,
  membershipId: string,
  ownerRoleKey: string
) {
  const otherOwners = await transaction
    .select({ id: organizationMemberships.id })
    .from(organizationMemberships)
    .innerJoin(
      membershipRoles,
      eq(membershipRoles.membershipId, organizationMemberships.id)
    )
    .innerJoin(roleTemplates, eq(roleTemplates.id, membershipRoles.roleTemplateId))
    .where(
      and(
        eq(organizationMemberships.organizationId, organizationId),
        ne(organizationMemberships.id, membershipId),
        eq(organizationMemberships.status, 'active'),
        lte(organizationMemberships.validFrom, sql`current_timestamp`),
        isNull(organizationMemberships.validUntil),
        eq(roleTemplates.key, ownerRoleKey),
        isNull(roleTemplates.archivedAt)
      )
    )
    .limit(1);
  if (!otherOwners[0]) {
    throw new MembershipManagementError(
      'The last active organization owner cannot be removed'
    );
  }
}
