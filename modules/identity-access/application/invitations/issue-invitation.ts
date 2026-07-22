import { and, eq, isNull, lte, ne, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { users } from '@/lib/db/schema/auth';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import { enqueueOutboxJob } from '@/platform/jobs';
import type { InvitationTokenService } from '@/platform/security/invitation-token';
import type { AccessScopeType } from '../../domain/access';
import {
  InvitationInvariantError,
  isInvitationScopeShapeValid,
  isValidInvitationEmail,
  normalizeInvitationEmail,
} from '../../domain/invitation';
import {
  authorizePermission,
  type AuthorizationDecision,
} from '../../domain/authorization';
import {
  applyAuthorizationDecisionToTransaction,
  withAuthorizedRequest,
} from '../request-context';
import {
  invitationScopeDistributors,
  invitations,
} from '../../infrastructure/db/invitation-schema';
import {
  organizationMemberships,
  roleTemplates,
} from '../../infrastructure/db/schema';
import { areCurrentGovernedDistributors } from '../../infrastructure/db/governance-scope';

export class InvitationConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvitationConflictError';
  }
}

export type IssueInvitationInput = {
  userId: string;
  organizationId: string;
  email: string;
  roleTemplateId: string;
  accessScopeType: AccessScopeType;
  distributorOrganizationIds?: readonly string[];
  expiresAt: Date;
  idempotencyKey: string;
  requestId: string;
};

export type IssueInvitationResult = {
  invitationId: string;
  status: 'pending';
};

const MAX_INVITATION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

export async function issueInvitation(
  database: Database,
  tokenService: InvitationTokenService,
  input: IssueInvitationInput
): Promise<IssueInvitationResult> {
  const normalizedEmail = normalizeInvitationEmail(input.email);
  const distributorOrganizationIds = input.distributorOrganizationIds ?? [];
  const now = new Date();

  if (!isValidInvitationEmail(normalizedEmail)) {
    throw new InvitationInvariantError('Invitation email is invalid');
  }
  if (
    !isInvitationScopeShapeValid({
      type: input.accessScopeType,
      distributorOrganizationIds,
    })
  ) {
    throw new InvitationInvariantError('Invitation access scope is malformed');
  }
  if (
    input.expiresAt.getTime() <= now.getTime() ||
    input.expiresAt.getTime() - now.getTime() > MAX_INVITATION_LIFETIME_MS
  ) {
    throw new InvitationInvariantError(
      'Invitation expiry must be in the future and no more than 30 days away'
    );
  }

  const requestedRoles = await database
    .select({ scopeType: roleTemplates.scopeType })
    .from(roleTemplates)
    .where(
      and(
        eq(roleTemplates.id, input.roleTemplateId),
        isNull(roleTemplates.archivedAt)
      )
    )
    .limit(1);
  const requestedRole = requestedRoles[0];
  if (!requestedRole || requestedRole.scopeType === 'platform') {
    throw new InvitationInvariantError('Invitation role is not assignable');
  }

  const invitePermission = `${requestedRole.scopeType}.members.invite`;

  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: invitePermission,
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.organizationId,
        operation: 'invitation.issue',
        key: input.idempotencyKey,
        request: {
          organizationId: input.organizationId,
          normalizedEmail,
          roleTemplateId: input.roleTemplateId,
          accessScopeType: input.accessScopeType,
          distributorOrganizationIds: [...distributorOrganizationIds].sort(),
          expiresAt: input.expiresAt.toISOString(),
        },
        expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      });

      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new InvitationConflictError(
            'Previous invitation request did not complete successfully'
          );
        }
        const invitationId = claim.resourceId;
        if (!invitationId || claim.resourceType !== 'invitation') {
          throw new InvitationConflictError(
            'Stored idempotency result is not an invitation'
          );
        }
        return { invitationId, status: 'pending' };
      }

      const currentRoles = await transaction
        .select({
          scopeType: roleTemplates.scopeType,
          key: roleTemplates.key,
          ownerOrganizationId: roleTemplates.ownerOrganizationId,
          assignabilityRank: roleTemplates.assignabilityRank,
        })
        .from(roleTemplates)
        .where(
          and(
            eq(roleTemplates.id, input.roleTemplateId),
            isNull(roleTemplates.archivedAt)
          )
        )
        .limit(1);
      const currentRole = currentRoles[0];

      if (
        !currentRole ||
        currentRole.scopeType !== context.selectedOrganization.type ||
        currentRole.ownerOrganizationId !== null
      ) {
        throw new InvitationInvariantError(
          'Role is not a compatible platform-managed role'
        );
      }

      let effectiveDecision: AuthorizationDecision = decision;
      if (
        currentRole.key === 'partner_owner' ||
        currentRole.key === 'distributor_owner'
      ) {
        effectiveDecision = authorizePermission(
          context,
          `${currentRole.scopeType}.members.assign_owner`
        );
        await applyAuthorizationDecisionToTransaction(
          transaction,
          effectiveDecision
        );
      }

      if (currentRole.assignabilityRank > effectiveDecision.assignabilityRank) {
        throw new InvitationInvariantError(
          'Requester cannot grant a role above their privilege ceiling'
        );
      }

      if (
        context.selectedOrganization.type === 'distributor' &&
        input.accessScopeType !== 'organization_only'
      ) {
        throw new InvitationInvariantError(
          'Distributor invitations must use organization-only scope'
        );
      }
      if (
        currentRole.key === 'partner_owner' &&
        input.accessScopeType !== 'all_governed'
      ) {
        throw new InvitationInvariantError(
          'Partner Owner invitations must include all governed Distributors'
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
        throw new InvitationInvariantError(
          'Selected Distributors are not actively governed by this Partner'
        );
      }

      await transaction
        .update(invitations)
        .set({ status: 'expired', expiredAt: now, updatedAt: now })
        .where(
          and(
            eq(invitations.organizationId, input.organizationId),
            eq(invitations.normalizedEmail, normalizedEmail),
            eq(invitations.status, 'pending'),
            lte(invitations.expiresAt, now)
          )
        );

      const existingUsers = await transaction
        .select({ id: users.id })
        .from(users)
        .where(sql`lower(${users.email}) = ${normalizedEmail}`)
        .limit(1);
      const invitedUserId = existingUsers[0]?.id ?? null;

      if (invitedUserId) {
        const existingMembership = await transaction
          .select({ id: organizationMemberships.id })
          .from(organizationMemberships)
          .innerJoin(
            organizations,
            eq(organizations.id, organizationMemberships.organizationId)
          )
          .where(
            and(
              eq(organizationMemberships.userId, invitedUserId),
              eq(organizationMemberships.organizationId, input.organizationId),
              ne(organizationMemberships.status, 'ended')
            )
          )
          .limit(1);

        if (existingMembership[0]) {
          throw new InvitationConflictError(
            'User already has a current membership in this organization'
          );
        }
      }

      const pendingInvitations = await transaction
        .select({ id: invitations.id })
        .from(invitations)
        .where(
          and(
            eq(invitations.organizationId, input.organizationId),
            eq(invitations.normalizedEmail, normalizedEmail),
            eq(invitations.status, 'pending')
          )
        )
        .limit(1);
      if (pendingInvitations[0]) {
        throw new InvitationConflictError(
          'A pending invitation already exists for this organization and email'
        );
      }

      const invitationId = crypto.randomUUID();
      const tokenVersion = 1;
      const tokenMaterial = await tokenService.issue(
        invitationId,
        tokenVersion
      );

      await transaction.insert(invitations).values({
        id: invitationId,
        organizationId: input.organizationId,
        normalizedEmail,
        invitedUserId,
        roleTemplateId: input.roleTemplateId,
        accessScopeType: input.accessScopeType,
        tokenHash: tokenMaterial.tokenHash,
        tokenVersion,
        tokenKeyVersion: tokenMaterial.keyVersion,
        expiresAt: input.expiresAt,
        invitedByUserId: input.userId,
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });

      if (input.accessScopeType === 'selected_distributors') {
        await transaction.insert(invitationScopeDistributors).values(
          distributorOrganizationIds.map((distributorOrganizationId) => ({
            invitationId,
            distributorOrganizationId,
          }))
        );
      }

      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, effectiveDecision),
        selectedOrganizationId: input.organizationId,
        targetType: 'invitation',
        targetId: invitationId,
        action: 'invitation.created',
        requestId: input.requestId,
        afterMetadata: {
          roleTemplateId: input.roleTemplateId,
          accessScopeType: input.accessScopeType,
          distributorOrganizationIds,
          expiresAt: input.expiresAt.toISOString(),
        },
      });

      await enqueueOutboxJob(transaction, {
        type: 'identity.invitation.deliver',
        schemaVersion: 1,
        aggregateType: 'invitation',
        aggregateId: invitationId,
        organizationId: input.organizationId,
        payload: { invitationId, tokenVersion },
        idempotencyKey: `invitation:${invitationId}:delivery:${tokenVersion}`,
      });

      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 201,
        responseEnvelope: { invitationId, status: 'pending' },
        resourceType: 'invitation',
        resourceId: invitationId,
      });

      return { invitationId, status: 'pending' };
    }
  );
}
