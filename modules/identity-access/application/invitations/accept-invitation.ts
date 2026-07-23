import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { users } from '@/lib/db/schema/auth';
import { appendAuditEvent } from '@/modules/governance-audit';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import { enqueueOutboxJob } from '@/platform/jobs';
import { databaseTimestamp } from '@/platform/db/timestamp';
import {
  canAcceptInvitation,
  hashInvitationToken,
} from '../../domain/invitation';
import {
  invitationScopeDistributors,
  invitations,
} from '../../infrastructure/db/invitation-schema';
import {
  membershipAccessScopes,
  membershipRoles,
  membershipScopeDistributors,
  organizationMemberships,
  roleTemplates,
} from '../../infrastructure/db/schema';
import { areCurrentGovernedDistributors } from '../../infrastructure/db/governance-scope';

export class InvitationClaimError extends Error {
  constructor(message = 'Invitation cannot be accepted') {
    super(message);
    this.name = 'InvitationClaimError';
  }
}

export type AcceptInvitationInput = {
  userId: string;
  token: string;
  requestId: string;
};

export type AcceptInvitationResult = {
  invitationId: string;
  membershipId: string;
  organizationId: string;
  organizationType: 'partner' | 'distributor';
  status: 'accepted';
};

export async function acceptInvitation(
  database: Database,
  input: AcceptInvitationInput
): Promise<AcceptInvitationResult> {
  const tokenHash = await hashInvitationToken(input.token);

  return database.transaction(
    async (transaction) => {
      await transaction.execute(sql`
        select
          set_config('app.user_id', ${input.userId}, true),
          set_config('app.selected_organization_id', '', true),
          set_config('app.invitation_token_hash', ${tokenHash}, true)
      `);
      const invitationRows = await transaction
        .select({
          id: invitations.id,
          organizationId: invitations.organizationId,
          normalizedEmail: invitations.normalizedEmail,
          invitedUserId: invitations.invitedUserId,
          roleTemplateId: invitations.roleTemplateId,
          accessScopeType: invitations.accessScopeType,
          status: invitations.status,
          expiresAt: invitations.expiresAt,
          invitedByUserId: invitations.invitedByUserId,
          acceptedMembershipId: invitations.acceptedMembershipId,
          organizationType: organizations.type,
        })
        .from(invitations)
        .innerJoin(
          organizations,
          eq(organizations.id, invitations.organizationId)
        )
        .where(eq(invitations.tokenHash, tokenHash))
        .limit(1)
        .for('update');
      const invitation = invitationRows[0];

      if (!invitation) throw new InvitationClaimError();

      await transaction.execute(sql`
        select set_config(
          'app.selected_organization_id',
          ${invitation.organizationId},
          true
        )
      `);

      if (
        invitation.status === 'accepted' &&
        invitation.acceptedMembershipId &&
        invitation.invitedUserId === input.userId
      ) {
        return {
          invitationId: invitation.id,
          membershipId: invitation.acceptedMembershipId,
          organizationId: invitation.organizationId,
          organizationType: invitation.organizationType,
          status: 'accepted',
        };
      }

      const nowRows = await transaction.execute<{ now: Date | string }>(
        sql`select current_timestamp as now`
      );
      const now = nowRows[0]?.now
        ? databaseTimestamp(nowRows[0].now)
        : new Date();

      if (!canAcceptInvitation(invitation, now)) {
        throw new InvitationClaimError();
      }

      const acceptingUsers = await transaction
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(eq(users.id, input.userId))
        .limit(1);
      const acceptingUser = acceptingUsers[0];

      if (
        !acceptingUser ||
        (invitation.invitedUserId !== null &&
          invitation.invitedUserId !== acceptingUser.id) ||
        (invitation.invitedUserId === null &&
          acceptingUser.email.trim().toLowerCase() !== invitation.normalizedEmail)
      ) {
        throw new InvitationClaimError();
      }

      const compatibleRoles = await transaction
        .select({
          id: roleTemplates.id,
          scopeType: roleTemplates.scopeType,
          ownerOrganizationId: roleTemplates.ownerOrganizationId,
        })
        .from(roleTemplates)
        .innerJoin(organizations, eq(organizations.id, invitation.organizationId))
        .where(
          and(
            eq(roleTemplates.id, invitation.roleTemplateId),
            isNull(roleTemplates.archivedAt),
            sql`${roleTemplates.scopeType} = ${organizations.type}::text`,
            eq(organizations.status, 'active')
          )
        )
        .limit(1);
      if (!compatibleRoles[0]) throw new InvitationClaimError();

      const existingMemberships = await transaction
        .select({ id: organizationMemberships.id })
        .from(organizationMemberships)
        .where(
          and(
            eq(organizationMemberships.userId, input.userId),
            eq(
              organizationMemberships.organizationId,
              invitation.organizationId
            ),
            ne(organizationMemberships.status, 'ended')
          )
        )
        .limit(1);
      if (existingMemberships[0]) {
        throw new InvitationClaimError(
          'A current membership already exists for this organization'
        );
      }

      const selectedDistributors = await transaction
        .select({
          distributorOrganizationId:
            invitationScopeDistributors.distributorOrganizationId,
        })
        .from(invitationScopeDistributors)
        .where(eq(invitationScopeDistributors.invitationId, invitation.id));

      if (
        (invitation.accessScopeType === 'selected_distributors') !==
        (selectedDistributors.length > 0)
      ) {
        throw new InvitationClaimError();
      }
      if (
        invitation.accessScopeType === 'selected_distributors' &&
        !(await areCurrentGovernedDistributors(
          transaction,
          invitation.organizationId,
          selectedDistributors.map(
            ({ distributorOrganizationId }) => distributorOrganizationId
          )
        ))
      ) {
        throw new InvitationClaimError();
      }

      const membershipId = crypto.randomUUID();
      await transaction.insert(organizationMemberships).values({
        id: membershipId,
        userId: input.userId,
        organizationId: invitation.organizationId,
        status: 'active',
        validFrom: now,
        createdByUserId: invitation.invitedByUserId,
        updatedByUserId: invitation.invitedByUserId,
      });
      await transaction.insert(membershipRoles).values({
        membershipId,
        roleTemplateId: invitation.roleTemplateId,
        grantedByUserId: invitation.invitedByUserId,
      });
      await transaction.insert(membershipAccessScopes).values({
        membershipId,
        scopeType: invitation.accessScopeType,
        grantedByUserId: invitation.invitedByUserId,
      });

      if (selectedDistributors.length > 0) {
        await transaction.insert(membershipScopeDistributors).values(
          selectedDistributors.map(({ distributorOrganizationId }) => ({
            membershipId,
            distributorOrganizationId,
          }))
        );
      }

      const accepted = await transaction
        .update(invitations)
        .set({
          status: 'accepted',
          invitedUserId: input.userId,
          acceptedMembershipId: membershipId,
          acceptedAt: now,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(
          and(eq(invitations.id, invitation.id), eq(invitations.status, 'pending'))
        )
        .returning({ id: invitations.id });
      if (!accepted[0]) throw new InvitationClaimError();

      // Possession of the single-use invitation delivered to this address is
      // the verification proof for invitation-only account creation.
      await transaction
        .update(users)
        .set({ emailVerified: true, updatedAt: now })
        .where(eq(users.id, input.userId));

      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        selectedOrganizationId: invitation.organizationId,
        accessPath: 'direct',
        targetType: 'invitation',
        targetId: invitation.id,
        action: 'invitation.accepted',
        requestId: input.requestId,
        afterMetadata: {
          membershipId,
          roleTemplateId: invitation.roleTemplateId,
          accessScopeType: invitation.accessScopeType,
        },
      });

      await enqueueOutboxJob(transaction, {
        type: 'identity.invitation.accepted',
        schemaVersion: 1,
        aggregateType: 'invitation',
        aggregateId: invitation.id,
        organizationId: invitation.organizationId,
        payload: { invitationId: invitation.id, membershipId },
        idempotencyKey: `invitation:${invitation.id}:accepted`,
      });

      return {
        invitationId: invitation.id,
        membershipId,
        organizationId: invitation.organizationId,
        organizationType: invitation.organizationType,
        status: 'accepted',
      };
    },
    { isolationLevel: 'serializable' }
  );
}
