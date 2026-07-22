import { and, eq, gt, isNull, lte, ne, or, sql } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import type { OrganizationType } from '@/modules/organizations';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import { enqueueOutboxJob } from '@/platform/jobs';
import {
  membershipAccessScopes,
  membershipRoles,
  membershipScopeDistributors,
  organizationMemberships,
  roleTemplates,
} from '../infrastructure/db/schema';
import { MembershipManagementError } from './manage-membership';
import { withAuthorizedRequest } from './request-context';

const MAX_MEMBERSHIP_HORIZON_MS = 5 * 365 * 24 * 60 * 60 * 1_000;

export async function updateMembershipValidity(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    organizationType: OrganizationType;
    membershipId: string;
    validUntil: Date | null;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const now = new Date();
  if (
    input.validUntil &&
    (input.validUntil.getTime() <= now.getTime() ||
      input.validUntil.getTime() > now.getTime() + MAX_MEMBERSHIP_HORIZON_MS)
  ) {
    throw new MembershipManagementError(
      'Membership expiry must be in the future and within five years'
    );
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
        operation: 'membership.validity.update',
        key: input.idempotencyKey,
        request: {
          membershipId: input.membershipId,
          validUntil: input.validUntil?.toISOString() ?? null,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') throw new MembershipManagementError();
        return {
          membershipId: input.membershipId,
          validUntil: input.validUntil?.toISOString() ?? null,
        };
      }

      await lockOrganization(transaction, input.organizationId);
      const rows = await transaction
        .select({
          id: organizationMemberships.id,
          status: organizationMemberships.status,
          validFrom: organizationMemberships.validFrom,
          validUntil: organizationMemberships.validUntil,
          roleKey: roleTemplates.key,
          roleRank: roleTemplates.assignabilityRank,
        })
        .from(organizationMemberships)
        .innerJoin(
          membershipRoles,
          eq(membershipRoles.membershipId, organizationMemberships.id)
        )
        .innerJoin(roleTemplates, eq(roleTemplates.id, membershipRoles.roleTemplateId))
        .where(
          and(
            eq(organizationMemberships.id, input.membershipId),
            eq(organizationMemberships.organizationId, input.organizationId)
          )
        )
        .for('update');
      if (rows.length === 0 || rows[0].status === 'ended') {
        throw new MembershipManagementError('Membership is not mutable');
      }
      if (
        rows[0].validUntil &&
        rows[0].validUntil.getTime() <= Date.now()
      ) {
        throw new MembershipManagementError('Expired memberships are immutable');
      }
      if (
        input.validUntil &&
        input.validUntil.getTime() <= rows[0].validFrom.getTime()
      ) {
        throw new MembershipManagementError('Expiry must follow membership start');
      }
      const targetRank = Math.max(...rows.map(({ roleRank }) => roleRank));
      if (targetRank > decision.assignabilityRank) {
        throw new MembershipManagementError('Membership exceeds privilege ceiling');
      }
      const ownerRoleKey = `${input.organizationType}_owner`;
      const targetIsOwner = rows.some(({ roleKey }) => roleKey === ownerRoleKey);
      if (targetIsOwner && input.validUntil) {
        const otherOwner = await findNonExpiringOwner(
          transaction,
          input.organizationId,
          input.membershipId,
          ownerRoleKey
        );
        if (!otherOwner) {
          throw new MembershipManagementError(
            'An owner cannot expire without another non-expiring recovery owner'
          );
        }
      }

      await transaction
        .update(organizationMemberships)
        .set({
          validUntil: input.validUntil,
          updatedAt: sql`current_timestamp`,
          updatedByUserId: input.userId,
        })
        .where(eq(organizationMemberships.id, input.membershipId));
      const response = {
        membershipId: input.membershipId,
        validUntil: input.validUntil?.toISOString() ?? null,
      };
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.organizationId,
        targetType: 'membership',
        targetId: input.membershipId,
        action: 'membership.validity_changed',
        requestId: input.requestId,
        beforeMetadata: {
          validUntil: rows[0].validUntil?.toISOString() ?? null,
        },
        afterMetadata: { validUntil: response.validUntil },
      });
      await enqueueOutboxJob(transaction, {
        type: 'identity.membership.validity_changed',
        schemaVersion: 1,
        aggregateType: 'membership',
        aggregateId: input.membershipId,
        organizationId: input.organizationId,
        payload: response,
        idempotencyKey: `membership:${input.membershipId}:validity:${claim.requestHash}`,
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'membership',
        resourceId: input.membershipId,
      });
      return response;
    }
  );
}

export async function transferOrganizationOwnership(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    organizationType: OrganizationType;
    sourceMembershipId: string;
    targetMembershipId: string;
    confirmation: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  if (input.sourceMembershipId === input.targetMembershipId) {
    throw new MembershipManagementError('Ownership target must be different');
  }
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: `${input.organizationType}.members.assign_owner`,
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (
        context.selectedOrganization.type !== input.organizationType ||
        input.confirmation.trim() !== context.selectedOrganization.name
      ) {
        throw new MembershipManagementError('Ownership confirmation did not match');
      }
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.organizationId,
        operation: 'membership.ownership.transfer',
        key: input.idempotencyKey,
        request: {
          sourceMembershipId: input.sourceMembershipId,
          targetMembershipId: input.targetMembershipId,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') throw new MembershipManagementError();
        return {
          sourceMembershipId: input.sourceMembershipId,
          targetMembershipId: input.targetMembershipId,
          status: 'completed' as const,
        };
      }

      await lockOrganization(transaction, input.organizationId);
      const membershipRows = await transaction
        .select({
          id: organizationMemberships.id,
          userId: organizationMemberships.userId,
          status: organizationMemberships.status,
          validFrom: organizationMemberships.validFrom,
          validUntil: organizationMemberships.validUntil,
        })
        .from(organizationMemberships)
        .where(
          and(
            eq(organizationMemberships.organizationId, input.organizationId),
            or(
              eq(organizationMemberships.id, input.sourceMembershipId),
              eq(organizationMemberships.id, input.targetMembershipId)
            ),
            eq(organizationMemberships.status, 'active'),
            lte(organizationMemberships.validFrom, sql`current_timestamp`),
            or(
              isNull(organizationMemberships.validUntil),
              gt(organizationMemberships.validUntil, sql`current_timestamp`)
            )
          )
        )
        .for('update');
      const source = membershipRows.find(
        ({ id }) => id === input.sourceMembershipId
      );
      const target = membershipRows.find(
        ({ id }) => id === input.targetMembershipId
      );
      if (!source || !target) {
        throw new MembershipManagementError(
          'Both ownership memberships must be currently active'
        );
      }
      if (target.validUntil !== null) {
        throw new MembershipManagementError(
          'Ownership cannot transfer to an expiring membership'
        );
      }

      const ownerRoleKey = `${input.organizationType}_owner`;
      const adminRoleKey = `${input.organizationType}_admin`;
      const systemRoleRows = await transaction
        .select({
          id: roleTemplates.id,
          key: roleTemplates.key,
        })
        .from(roleTemplates)
        .where(
          and(
            eq(roleTemplates.scopeType, input.organizationType),
            isNull(roleTemplates.ownerOrganizationId),
            isNull(roleTemplates.archivedAt),
            or(
              eq(roleTemplates.key, ownerRoleKey),
              eq(roleTemplates.key, adminRoleKey)
            )
          )
        );
      const ownerRole = systemRoleRows.find(({ key }) => key === ownerRoleKey);
      const adminRole = systemRoleRows.find(({ key }) => key === adminRoleKey);
      if (!ownerRole || !adminRole) {
        throw new MembershipManagementError('System ownership roles are unavailable');
      }
      const sourceOwnerRows = await transaction
        .select({ membershipId: membershipRoles.membershipId })
        .from(membershipRoles)
        .where(
          and(
            eq(membershipRoles.membershipId, source.id),
            eq(membershipRoles.roleTemplateId, ownerRole.id)
          )
        )
        .limit(1);
      if (!sourceOwnerRows[0]) {
        throw new MembershipManagementError('Source membership is not an owner');
      }
      const targetOwnerRows = await transaction
        .select({ membershipId: membershipRoles.membershipId })
        .from(membershipRoles)
        .where(
          and(
            eq(membershipRoles.membershipId, target.id),
            eq(membershipRoles.roleTemplateId, ownerRole.id)
          )
        )
        .limit(1);
      if (targetOwnerRows[0]) {
        throw new MembershipManagementError('Target membership is already an owner');
      }

      await transaction.insert(membershipRoles).values({
        membershipId: target.id,
        roleTemplateId: ownerRole.id,
        grantedByUserId: input.userId,
      });
      await transaction
        .insert(membershipRoles)
        .values({
          membershipId: source.id,
          roleTemplateId: adminRole.id,
          grantedByUserId: input.userId,
        })
        .onConflictDoNothing();
      await transaction
        .delete(membershipRoles)
        .where(
          and(
            eq(membershipRoles.membershipId, source.id),
            eq(membershipRoles.roleTemplateId, ownerRole.id)
          )
        );
      await transaction
        .delete(membershipScopeDistributors)
        .where(eq(membershipScopeDistributors.membershipId, target.id));
      await transaction
        .insert(membershipAccessScopes)
        .values({
          membershipId: target.id,
          scopeType:
            input.organizationType === 'partner'
              ? 'all_governed'
              : 'organization_only',
          grantedByUserId: input.userId,
        })
        .onConflictDoUpdate({
          target: membershipAccessScopes.membershipId,
          set: {
            scopeType:
              input.organizationType === 'partner'
                ? 'all_governed'
                : 'organization_only',
            grantedByUserId: input.userId,
            grantedAt: sql`current_timestamp`,
          },
        });

      const response = {
        sourceMembershipId: source.id,
        targetMembershipId: target.id,
        status: 'completed' as const,
      };
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.organizationId,
        targetType: 'organization_ownership',
        targetId: input.organizationId,
        action: 'membership.ownership_transferred',
        requestId: input.requestId,
        beforeMetadata: {
          ownerMembershipId: source.id,
          ownerUserId: source.userId,
        },
        afterMetadata: {
          ownerMembershipId: target.id,
          ownerUserId: target.userId,
        },
      });
      await enqueueOutboxJob(transaction, {
        type: 'identity.membership.ownership_transferred',
        schemaVersion: 1,
        aggregateType: 'organization',
        aggregateId: input.organizationId,
        organizationId: input.organizationId,
        payload: response,
        idempotencyKey: `organization:${input.organizationId}:ownership:${claim.requestHash}`,
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'organization',
        resourceId: input.organizationId,
      });
      return response;
    }
  );
}

async function findNonExpiringOwner(
  transaction: DatabaseTransaction,
  organizationId: string,
  excludedMembershipId: string,
  ownerRoleKey: string
) {
  const rows = await transaction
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
        ne(organizationMemberships.id, excludedMembershipId),
        eq(organizationMemberships.status, 'active'),
        lte(organizationMemberships.validFrom, sql`current_timestamp`),
        isNull(organizationMemberships.validUntil),
        eq(roleTemplates.key, ownerRoleKey),
        isNull(roleTemplates.archivedAt)
      )
    )
    .limit(1);
  return rows[0] ?? null;
}

async function lockOrganization(
  transaction: DatabaseTransaction,
  organizationId: string
) {
  await transaction.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${organizationId}, 0))`
  );
}
