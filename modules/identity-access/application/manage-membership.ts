import { and, eq, isNull, lte, ne, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { sessions } from '@/lib/db/schema/auth';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import type { OrganizationType } from '@/modules/organizations/domain/organization';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import { enqueueOutboxJob } from '@/platform/jobs';
import {
  authorizePermission,
  type AuthorizationDecision,
} from '../domain/authorization';
import type { MembershipStatus } from '../domain/access';
import {
  membershipRoles,
  organizationMemberships,
  roleTemplates,
} from '../infrastructure/db/schema';
import {
  applyAuthorizationDecisionToTransaction,
  withAuthorizedRequest,
} from './request-context';

export class MembershipManagementError extends Error {
  constructor(message = 'Membership cannot be changed') {
    super(message);
    this.name = 'MembershipManagementError';
  }
}

export async function updateMembershipStatus(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    organizationType: OrganizationType;
    membershipId: string;
    status: MembershipStatus;
    idempotencyKey: string;
    requestId: string;
  }
) {
  if (!['active', 'suspended', 'ended'].includes(input.status)) {
    throw new MembershipManagementError();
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
        operation: 'membership.status.update',
        key: input.idempotencyKey,
        request: { membershipId: input.membershipId, status: input.status },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') throw new MembershipManagementError();
        return { membershipId: input.membershipId, status: input.status };
      }

      // Serialize owner-removal decisions for this organization.
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${input.organizationId}, 0))`
      );
      const rows = await transaction
        .select({
          id: organizationMemberships.id,
          userId: organizationMemberships.userId,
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
      if (rows.length === 0) throw new MembershipManagementError();

      const currentStatus = rows[0].status;
      if (currentStatus === 'ended' && input.status !== 'ended') {
        throw new MembershipManagementError('Ended memberships are immutable');
      }
      if (currentStatus === input.status) {
        await completeIdempotencyKey(transaction, {
          id: claim.id,
          state: 'completed',
          responseStatus: 200,
          responseEnvelope: { membershipId: input.membershipId, status: input.status },
          resourceType: 'membership',
          resourceId: input.membershipId,
        });
        return { membershipId: input.membershipId, status: input.status };
      }
      if (
        rows[0].validUntil !== null &&
        rows[0].validUntil.getTime() <= Date.now()
      ) {
        throw new MembershipManagementError(
          'Expired memberships are immutable'
        );
      }
      if (
        input.status === 'active' &&
        rows[0].validUntil !== null &&
        rows[0].validUntil.getTime() <= Date.now()
      ) {
        throw new MembershipManagementError(
          'An expired membership cannot be reactivated'
        );
      }

      const ownerRoleKey = `${input.organizationType}_owner`;
      const targetIsOwner = rows.some(({ roleKey }) => roleKey === ownerRoleKey);
      const targetRank = Math.max(...rows.map(({ roleRank }) => roleRank));
      let effectiveDecision: AuthorizationDecision = decision;
      if (targetIsOwner) {
        effectiveDecision = authorizePermission(
          context,
          `${input.organizationType}.members.assign_owner`
        );
        await applyAuthorizationDecisionToTransaction(
          transaction,
          effectiveDecision
        );
      }
      if (targetRank > effectiveDecision.assignabilityRank) {
        throw new MembershipManagementError();
      }

      if (targetIsOwner && input.status !== 'active') {
        const otherOwners = await transaction
          .select({ id: organizationMemberships.id })
          .from(organizationMemberships)
          .innerJoin(
            membershipRoles,
            eq(membershipRoles.membershipId, organizationMemberships.id)
          )
          .innerJoin(
            roleTemplates,
            eq(roleTemplates.id, membershipRoles.roleTemplateId)
          )
          .where(
            and(
              eq(organizationMemberships.organizationId, input.organizationId),
              ne(organizationMemberships.id, input.membershipId),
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

      const now = new Date();
      await transaction
        .update(organizationMemberships)
        .set({
          status: input.status,
          validUntil: input.status === 'ended' ? now : rows[0].validUntil,
          endedAt: input.status === 'ended' ? now : null,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(organizationMemberships.id, input.membershipId));
      if (input.status !== 'active') {
        await transaction
          .delete(sessions)
          .where(eq(sessions.userId, rows[0].userId));
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, effectiveDecision),
        selectedOrganizationId: input.organizationId,
        targetType: 'membership',
        targetId: input.membershipId,
        action: 'membership.status_changed',
        requestId: input.requestId,
        beforeMetadata: { status: currentStatus },
        afterMetadata: { status: input.status },
      });
      await enqueueOutboxJob(transaction, {
        type: 'identity.membership.status_changed',
        schemaVersion: 1,
        aggregateType: 'membership',
        aggregateId: input.membershipId,
        organizationId: input.organizationId,
        payload: {
          membershipId: input.membershipId,
          previousStatus: currentStatus,
          status: input.status,
        },
        idempotencyKey: `membership:${input.membershipId}:status:${input.status}:${now.toISOString()}`,
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: { membershipId: input.membershipId, status: input.status },
        resourceType: 'membership',
        resourceId: input.membershipId,
      });
      return { membershipId: input.membershipId, status: input.status };
    }
  );
}
