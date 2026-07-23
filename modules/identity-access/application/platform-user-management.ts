import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { sessions, users } from '@/lib/db/schema/auth';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import {
  membershipRoles,
  organizationMemberships,
  platformMemberships,
  roleTemplates,
} from '../infrastructure/db/schema';
import { withAuthorizedPlatformRequest } from './platform-authorization';

export class IdentityManagementError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IdentityManagementError';
  }
}

export async function loadPlatformUserManagement(
  database: Database,
  input: { userId: string; requestId: string }
) {
  return withAuthorizedPlatformRequest(
    database,
    { ...input, permissionKey: 'platform.users.read' },
    async ({ transaction }) => {
      const identities = await transaction
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          phone: users.phone,
          emailVerified: users.emailVerified,
          identityStatus: users.identityStatus,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(asc(users.email));
      const userIds = identities.map(({ id }) => id);
      const membershipRows = userIds.length
        ? await transaction
            .select({
              userId: organizationMemberships.userId,
              membershipId: organizationMemberships.id,
              organizationId: organizations.id,
              organizationName: organizations.name,
              organizationType: organizations.type,
              membershipStatus: organizationMemberships.status,
              roleName: roleTemplates.name,
            })
            .from(organizationMemberships)
            .innerJoin(
              organizations,
              eq(organizations.id, organizationMemberships.organizationId)
            )
            .leftJoin(
              membershipRoles,
              eq(membershipRoles.membershipId, organizationMemberships.id)
            )
            .leftJoin(
              roleTemplates,
              eq(roleTemplates.id, membershipRoles.roleTemplateId)
            )
            .where(inArray(organizationMemberships.userId, userIds))
        : [];
      const invitationTargets = await transaction
        .select({
          organizationId: organizations.id,
          organizationName: organizations.name,
          organizationType: organizations.type,
          roleTemplateId: roleTemplates.id,
          roleKey: roleTemplates.key,
          roleName: roleTemplates.name,
        })
        .from(organizations)
        .innerJoin(
          roleTemplates,
          and(
            sql`${roleTemplates.scopeType} = ${organizations.type}::text`,
            sql`${roleTemplates.ownerOrganizationId} is null`,
            sql`${roleTemplates.archivedAt} is null`
          )
        )
        .where(ne(organizations.status, 'archived'))
        .orderBy(asc(organizations.name), asc(roleTemplates.assignabilityRank));
      return {
        users: identities.map((identity) => ({
          ...identity,
          createdAt: identity.createdAt.toISOString(),
          memberships: membershipRows
            .filter(({ userId }) => userId === identity.id)
            .map((membership) => ({
              membershipId: membership.membershipId,
              organizationId: membership.organizationId,
              organizationName: membership.organizationName,
              organizationType: membership.organizationType,
              membershipStatus: membership.membershipStatus,
              roleName: membership.roleName,
            })),
        })),
        invitationTargets,
      };
    }
  );
}

export async function updateUserIdentity(
  database: Database,
  input: {
    actorUserId: string;
    targetUserId: string;
    name?: string | null;
    phone?: string | null;
    identityStatus?: 'active' | 'disabled' | 'archived';
    revokeSessions?: boolean;
    idempotencyKey: string;
    requestId: string;
  }
) {
  if (input.actorUserId === input.targetUserId && input.identityStatus !== 'active') {
    throw new IdentityManagementError('You cannot disable or archive your own identity');
  }
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.actorUserId,
      permissionKey: 'platform.users.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.actorUserId,
        operation: 'identity.update',
        key: input.idempotencyKey,
        request: input,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') throw new IdentityManagementError('Identity update is incomplete');
        return { userId: input.targetUserId, status: 'updated' as const };
      }
      const current = await transaction
        .select({
          name: users.name,
          phone: users.phone,
          identityStatus: users.identityStatus,
        })
        .from(users)
        .where(eq(users.id, input.targetUserId))
        .limit(1)
        .for('update');
      if (!current[0]) throw new IdentityManagementError('Identity not found');
      if (current[0].identityStatus === 'archived' && input.identityStatus !== 'archived') {
        throw new IdentityManagementError('Archived identities cannot be reactivated');
      }
      const now = new Date();
      const nextStatus = input.identityStatus ?? current[0].identityStatus;
      if (nextStatus === 'archived') {
        await transaction
          .update(organizationMemberships)
          .set({ status: 'ended', validUntil: now, endedAt: now, updatedAt: now, updatedByUserId: input.actorUserId })
          .where(and(eq(organizationMemberships.userId, input.targetUserId), ne(organizationMemberships.status, 'ended')));
        await transaction
          .update(platformMemberships)
          .set({ status: 'ended', validUntil: now, endedAt: now, updatedAt: now, updatedByUserId: input.actorUserId })
          .where(and(eq(platformMemberships.userId, input.targetUserId), ne(platformMemberships.status, 'ended')));
      }
      await transaction
        .update(users)
        .set({
          ...(input.name !== undefined ? { name: input.name?.trim() || null } : {}),
          ...(input.phone !== undefined ? { phone: input.phone?.trim() || null } : {}),
          identityStatus: nextStatus,
          disabledAt: nextStatus === 'disabled' ? now : null,
          archivedAt: nextStatus === 'archived' ? now : null,
          updatedAt: now,
        })
        .where(eq(users.id, input.targetUserId));
      if (input.revokeSessions || nextStatus !== 'active') {
        await transaction.delete(sessions).where(eq(sessions.userId, input.targetUserId));
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.actorUserId, decision),
        targetType: 'user',
        targetId: input.targetUserId,
        action: nextStatus === 'archived' ? 'identity.archived' : 'identity.updated',
        requestId: input.requestId,
        beforeMetadata: current[0],
        afterMetadata: {
          name: input.name,
          phone: input.phone,
          identityStatus: nextStatus,
          sessionsRevoked: Boolean(input.revokeSessions || nextStatus !== 'active'),
        },
      });
      const response = { userId: input.targetUserId, status: 'updated' as const };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'user',
        resourceId: input.targetUserId,
      });
      return response;
    }
  );
}
