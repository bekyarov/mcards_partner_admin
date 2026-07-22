import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import { enqueueOutboxJob } from '@/platform/jobs';
import type { InvitationTokenService } from '@/platform/security/invitation-token';
import type { OrganizationType } from '@/modules/organizations/domain/organization';
import {
  authorizePermission,
  type AuthorizationDecision,
} from '../../domain/authorization';
import { InvitationInvariantError } from '../../domain/invitation';
import { areCurrentGovernedDistributors } from '../../infrastructure/db/governance-scope';
import {
  invitationScopeDistributors,
  invitations,
} from '../../infrastructure/db/invitation-schema';
import { roleTemplates } from '../../infrastructure/db/schema';
import {
  applyAuthorizationDecisionToTransaction,
  withAuthorizedRequest,
} from '../request-context';

export class InvitationManagementError extends Error {
  constructor(message = 'Invitation cannot be changed') {
    super(message);
    this.name = 'InvitationManagementError';
  }
}

type InvitationManagementInput = {
  userId: string;
  organizationId: string;
  organizationType: OrganizationType;
  invitationId: string;
  idempotencyKey: string;
  requestId: string;
};

export async function revokeInvitation(
  database: Database,
  input: InvitationManagementInput
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: `${input.organizationType}.members.manage`,
      requestId: input.requestId,
    },
    async ({ transaction, decision, context }) => {
      if (context.selectedOrganization.type !== input.organizationType) {
        throw new InvitationManagementError();
      }
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.organizationId,
        operation: 'invitation.revoke',
        key: input.idempotencyKey,
        request: { invitationId: input.invitationId },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') throw new InvitationManagementError();
        return { invitationId: input.invitationId, status: 'revoked' as const };
      }

      const rows = await transaction
        .select({
          id: invitations.id,
          status: invitations.status,
          expiresAt: invitations.expiresAt,
        })
        .from(invitations)
        .where(
          and(
            eq(invitations.id, input.invitationId),
            eq(invitations.organizationId, input.organizationId)
          )
        )
        .limit(1)
        .for('update');
      const invitation = rows[0];
      if (!invitation) throw new InvitationManagementError();
      if (invitation.status === 'revoked') {
        await completeIdempotencyKey(transaction, {
          id: claim.id,
          state: 'completed',
          responseStatus: 200,
          responseEnvelope: { invitationId: invitation.id, status: 'revoked' },
          resourceType: 'invitation',
          resourceId: invitation.id,
        });
        return { invitationId: invitation.id, status: 'revoked' as const };
      }
      if (
        invitation.status !== 'pending' ||
        invitation.expiresAt.getTime() <= Date.now()
      ) {
        throw new InvitationManagementError();
      }

      const now = new Date();
      await transaction
        .update(invitations)
        .set({
          status: 'revoked',
          revokedAt: now,
          revokedByUserId: input.userId,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(
          and(
            eq(invitations.id, invitation.id),
            eq(invitations.status, 'pending')
          )
        );
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.organizationId,
        targetType: 'invitation',
        targetId: invitation.id,
        action: 'invitation.revoked',
        requestId: input.requestId,
        beforeMetadata: { status: 'pending' },
        afterMetadata: { status: 'revoked' },
      });
      await enqueueOutboxJob(transaction, {
        type: 'identity.invitation.revoked',
        schemaVersion: 1,
        aggregateType: 'invitation',
        aggregateId: invitation.id,
        organizationId: input.organizationId,
        payload: { invitationId: invitation.id },
        idempotencyKey: `invitation:${invitation.id}:revoked`,
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: { invitationId: invitation.id, status: 'revoked' },
        resourceType: 'invitation',
        resourceId: invitation.id,
      });
      return { invitationId: invitation.id, status: 'revoked' as const };
    }
  );
}

export async function resendInvitation(
  database: Database,
  tokenService: InvitationTokenService,
  input: InvitationManagementInput & { expiresAt: Date }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: `${input.organizationType}.members.invite`,
      requestId: input.requestId,
    },
    async ({ transaction, decision, context }) => {
      if (
        context.selectedOrganization.type !== input.organizationType ||
        input.expiresAt.getTime() <= Date.now() ||
        input.expiresAt.getTime() - Date.now() > 30 * 24 * 60 * 60 * 1000
      ) {
        throw new InvitationInvariantError('Invalid invitation resend request');
      }
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.organizationId,
        operation: 'invitation.resend',
        key: input.idempotencyKey,
        request: {
          invitationId: input.invitationId,
          expiresAt: input.expiresAt.toISOString(),
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') throw new InvitationManagementError();
        return {
          invitationId: input.invitationId,
          status: 'pending' as const,
          tokenVersion: Number(claim.responseEnvelope?.tokenVersion),
        };
      }

      const rows = await transaction
        .select({
          id: invitations.id,
          status: invitations.status,
          expiresAt: invitations.expiresAt,
          tokenVersion: invitations.tokenVersion,
          roleTemplateId: invitations.roleTemplateId,
          accessScopeType: invitations.accessScopeType,
          roleKey: roleTemplates.key,
          roleRank: roleTemplates.assignabilityRank,
          roleArchivedAt: roleTemplates.archivedAt,
          roleOwnerOrganizationId: roleTemplates.ownerOrganizationId,
          roleScopeType: roleTemplates.scopeType,
        })
        .from(invitations)
        .innerJoin(roleTemplates, eq(roleTemplates.id, invitations.roleTemplateId))
        .where(
          and(
            eq(invitations.id, input.invitationId),
            eq(invitations.organizationId, input.organizationId)
          )
        )
        .limit(1)
        .for('update');
      const invitation = rows[0];
      if (
        !invitation ||
        invitation.status !== 'pending' ||
        invitation.expiresAt.getTime() <= Date.now() ||
        invitation.roleArchivedAt !== null ||
        invitation.roleOwnerOrganizationId !== null ||
        invitation.roleScopeType !== input.organizationType
      ) {
        throw new InvitationManagementError();
      }

      let effectiveDecision: AuthorizationDecision = decision;
      if (invitation.roleKey.endsWith('_owner')) {
        effectiveDecision = authorizePermission(
          context,
          `${input.organizationType}.members.assign_owner`
        );
        await applyAuthorizationDecisionToTransaction(
          transaction,
          effectiveDecision
        );
      }
      if (invitation.roleRank > effectiveDecision.assignabilityRank) {
        throw new InvitationManagementError();
      }

      const selectedDistributors =
        invitation.accessScopeType === 'selected_distributors'
          ? await transaction
              .select({
                id: invitationScopeDistributors.distributorOrganizationId,
              })
              .from(invitationScopeDistributors)
              .where(
                eq(invitationScopeDistributors.invitationId, invitation.id)
              )
          : [];
      if (
        invitation.accessScopeType === 'selected_distributors' &&
        !(await areCurrentGovernedDistributors(
          transaction,
          input.organizationId,
          selectedDistributors.map(({ id }) => id)
        ))
      ) {
        throw new InvitationManagementError();
      }

      const tokenVersion = invitation.tokenVersion + 1;
      const tokenMaterial = await tokenService.issue(invitation.id, tokenVersion);
      const updated = await transaction
        .update(invitations)
        .set({
          tokenHash: tokenMaterial.tokenHash,
          tokenVersion,
          tokenKeyVersion: tokenMaterial.keyVersion,
          expiresAt: input.expiresAt,
          updatedAt: sql`current_timestamp`,
          updatedByUserId: input.userId,
        })
        .where(
          and(
            eq(invitations.id, invitation.id),
            eq(invitations.status, 'pending'),
            eq(invitations.tokenVersion, invitation.tokenVersion)
          )
        )
        .returning({ id: invitations.id });
      if (!updated[0]) throw new InvitationManagementError();

      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, effectiveDecision),
        selectedOrganizationId: input.organizationId,
        targetType: 'invitation',
        targetId: invitation.id,
        action: 'invitation.resent',
        requestId: input.requestId,
        beforeMetadata: {
          tokenVersion: invitation.tokenVersion,
          expiresAt: invitation.expiresAt.toISOString(),
        },
        afterMetadata: {
          tokenVersion,
          expiresAt: input.expiresAt.toISOString(),
        },
      });
      await enqueueOutboxJob(transaction, {
        type: 'identity.invitation.deliver',
        schemaVersion: 1,
        aggregateType: 'invitation',
        aggregateId: invitation.id,
        organizationId: input.organizationId,
        payload: { invitationId: invitation.id, tokenVersion },
        idempotencyKey: `invitation:${invitation.id}:delivery:${tokenVersion}`,
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: {
          invitationId: invitation.id,
          status: 'pending',
          tokenVersion,
        },
        resourceType: 'invitation',
        resourceId: invitation.id,
      });
      return {
        invitationId: invitation.id,
        status: 'pending' as const,
        tokenVersion,
      };
    }
  );
}
