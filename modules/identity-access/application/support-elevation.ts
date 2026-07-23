import { and, desc, eq, gt, or, sql } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import { users } from '@/lib/db/schema/auth';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import { enqueueOutboxJob } from '@/platform/jobs';
import {
  supportElevationGrant,
  supportElevationProfiles,
  type SupportElevationProfile,
} from '../domain/access';
import {
  supportElevationPermissions,
  supportElevationRequests,
} from '../infrastructure/db/schema';
import {
  findCurrentPlatformMembership,
  loadPlatformAuthorizationGrant,
} from '../infrastructure/db/queries';
import { withAuthorizedPlatformRequest } from './platform-authorization';

export class SupportElevationError extends Error {
  constructor(message = 'Support elevation cannot be changed') {
    super(message);
    this.name = 'SupportElevationError';
  }
}

export type SupportElevationManagementModel = {
  currentUserId: string;
  canApprove: boolean;
  organizations: Array<{
    id: string;
    name: string;
    type: 'partner' | 'distributor';
  }>;
  requests: Array<{
    id: string;
    requesterUserId: string;
    requesterName: string | null;
    requesterEmail: string;
    organizationId: string;
    organizationName: string;
    organizationType: 'partner' | 'distributor';
    profile: SupportElevationProfile;
    status: 'requested' | 'approved' | 'rejected' | 'revoked' | 'expired';
    reason: string;
    durationMinutes: number;
    requestedAt: string;
    expiresAt: string | null;
    decisionReason: string | null;
  }>;
};

export async function loadSupportElevationManagement(
  database: Database,
  input: { userId: string; requestId: string }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.support.request_elevation',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const platformMembership = await findCurrentPlatformMembership(
        transaction,
        input.userId
      );
      if (!platformMembership) throw new SupportElevationError();
      const grant = await loadPlatformAuthorizationGrant(
        transaction,
        platformMembership.membershipId
      );
      const canApprove = grant.permissionKeys.includes(
        'platform.support.approve_elevation'
      );
      const organizationRows = await transaction
        .select({
          id: organizations.id,
          name: organizations.name,
          type: organizations.type,
        })
        .from(organizations)
        .where(eq(organizations.status, 'active'))
        .orderBy(organizations.name);
      const requestRows = await transaction
        .select({
          id: supportElevationRequests.id,
          requesterUserId: supportElevationRequests.requesterUserId,
          requesterName: users.name,
          requesterEmail: users.email,
          organizationId: supportElevationRequests.organizationId,
          organizationName: organizations.name,
          organizationType: organizations.type,
          profile: supportElevationRequests.profile,
          status: supportElevationRequests.status,
          reason: supportElevationRequests.reason,
          durationMinutes: supportElevationRequests.durationMinutes,
          requestedAt: supportElevationRequests.requestedAt,
          expiresAt: supportElevationRequests.expiresAt,
          decisionReason: supportElevationRequests.decisionReason,
        })
        .from(supportElevationRequests)
        .innerJoin(users, eq(users.id, supportElevationRequests.requesterUserId))
        .innerJoin(
          organizations,
          eq(organizations.id, supportElevationRequests.organizationId)
        )
        .where(
          canApprove
            ? sql`true`
            : eq(supportElevationRequests.requesterUserId, input.userId)
        )
        .orderBy(desc(supportElevationRequests.requestedAt))
        .limit(100);
      const now = Date.now();
      return {
        currentUserId: input.userId,
        canApprove,
        organizations: organizationRows,
        requests: requestRows.map((request) => ({
          ...request,
          status:
            request.status === 'approved' &&
            request.expiresAt &&
            request.expiresAt.getTime() <= now
              ? 'expired' as const
              : request.status,
          requestedAt: request.requestedAt.toISOString(),
          expiresAt: request.expiresAt?.toISOString() ?? null,
        })),
      } satisfies SupportElevationManagementModel;
    }
  );
}

export async function requestSupportElevation(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    profile: SupportElevationProfile;
    reason: string;
    durationMinutes: number;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const reason = input.reason.trim();
  if (
    !supportElevationProfiles.includes(input.profile) ||
    !reason ||
    reason.length > 2_000 ||
    !Number.isInteger(input.durationMinutes) ||
    input.durationMinutes < 15 ||
    input.durationMinutes > 240
  ) {
    throw new SupportElevationError('Elevation request is malformed');
  }
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.support.request_elevation',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.organizationId,
        operation: 'support.elevation.request',
        key: input.idempotencyKey,
        request: {
          organizationId: input.organizationId,
          profile: input.profile,
          reason,
          durationMinutes: input.durationMinutes,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed' || !claim.resourceId) {
          throw new SupportElevationError('Elevation request is incomplete');
        }
        return { requestId: claim.resourceId, status: 'requested' as const };
      }
      await lockElevationScope(transaction, input.userId, input.organizationId);
      const organizationRows = await transaction
        .select({ id: organizations.id, type: organizations.type })
        .from(organizations)
        .where(
          and(
            eq(organizations.id, input.organizationId),
            eq(organizations.status, 'active')
          )
        )
        .limit(1);
      if (!organizationRows[0]) throw new SupportElevationError('Organization not found');
      await assertNoOpenElevation(transaction, input.userId, input.organizationId);
      const requestId = crypto.randomUUID();
      const elevation = supportElevationGrant(
        organizationRows[0].type,
        input.profile
      );
      await transaction.insert(supportElevationRequests).values({
        id: requestId,
        requesterUserId: input.userId,
        organizationId: input.organizationId,
        profile: input.profile,
        status: 'requested',
        reason,
        durationMinutes: input.durationMinutes,
        assignabilityRank: elevation.assignabilityRank,
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.organizationId,
        targetType: 'support_elevation',
        targetId: requestId,
        action: 'support.elevation_requested',
        requestId: input.requestId,
        afterMetadata: {
          organizationId: input.organizationId,
          profile: input.profile,
          durationMinutes: input.durationMinutes,
        },
      });
      await enqueueSupportElevationEvent(transaction, {
        requestId,
        organizationId: input.organizationId,
        event: 'requested',
      });
      const response = { requestId, status: 'requested' as const };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 201,
        responseEnvelope: response,
        resourceType: 'support_elevation',
        resourceId: requestId,
      });
      return response;
    }
  );
}

export async function decideSupportElevation(
  database: Database,
  input: {
    userId: string;
    elevationRequestId: string;
    action: 'approve' | 'reject' | 'revoke';
    reason?: string | null;
    idempotencyKey: string;
    requestId: string;
  }
) {
  return changeSupportElevation(database, {
    ...input,
    requiredPermission: 'platform.support.approve_elevation',
    ownRevocationOnly: false,
  });
}

export async function revokeOwnSupportElevation(
  database: Database,
  input: {
    userId: string;
    elevationRequestId: string;
    reason?: string | null;
    idempotencyKey: string;
    requestId: string;
  }
) {
  return changeSupportElevation(database, {
    ...input,
    action: 'revoke' as const,
    requiredPermission: 'platform.support.request_elevation',
    ownRevocationOnly: true,
  });
}

async function changeSupportElevation(
  database: Database,
  input: {
    userId: string;
    elevationRequestId: string;
    action: 'approve' | 'reject' | 'revoke';
    reason?: string | null;
    idempotencyKey: string;
    requestId: string;
    requiredPermission: string;
    ownRevocationOnly: boolean;
  }
) {
  const reason = input.reason?.trim() || null;
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: input.requiredPermission,
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: null,
        operation: `support.elevation.${input.action}`,
        key: input.idempotencyKey,
        request: { elevationRequestId: input.elevationRequestId, reason },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') throw new SupportElevationError();
        return {
          requestId: input.elevationRequestId,
          status: input.action === 'approve' ? 'approved' as const : input.action === 'reject' ? 'rejected' as const : 'revoked' as const,
        };
      }
      const rows = await transaction
        .select({
          id: supportElevationRequests.id,
          requesterUserId: supportElevationRequests.requesterUserId,
          organizationId: supportElevationRequests.organizationId,
          profile: supportElevationRequests.profile,
          status: supportElevationRequests.status,
          durationMinutes: supportElevationRequests.durationMinutes,
        })
        .from(supportElevationRequests)
        .where(eq(supportElevationRequests.id, input.elevationRequestId))
        .limit(1)
        .for('update');
      const elevation = rows[0];
      if (!elevation) throw new SupportElevationError('Elevation request not found');
      if (input.ownRevocationOnly && elevation.requesterUserId !== input.userId) {
        throw new SupportElevationError('Only the requester can self-revoke');
      }
      if (
        (input.action === 'approve' || input.action === 'reject') &&
        elevation.requesterUserId === input.userId
      ) {
        throw new SupportElevationError('Elevation requires a separate approver');
      }
      await lockElevationScope(
        transaction,
        elevation.requesterUserId,
        elevation.organizationId
      );
      const now = new Date();
      let status: 'approved' | 'rejected' | 'revoked';
      if (input.action === 'approve') {
        if (elevation.status !== 'requested') throw new SupportElevationError();
        await assertNoActiveApprovedElevation(
          transaction,
          elevation.requesterUserId,
          elevation.organizationId,
          elevation.id
        );
        const requesterMembership = await findCurrentPlatformMembership(
          transaction,
          elevation.requesterUserId
        );
        if (!requesterMembership) {
          throw new SupportElevationError('Requester no longer has platform access');
        }
        const organizationRows = await transaction
          .select({ type: organizations.type })
          .from(organizations)
          .where(
            and(
              eq(organizations.id, elevation.organizationId),
              eq(organizations.status, 'active')
            )
          )
          .limit(1);
        if (!organizationRows[0]) throw new SupportElevationError('Organization is inactive');
        const grant = supportElevationGrant(
          organizationRows[0].type,
          elevation.profile
        );
        const expiresAt = new Date(
          now.getTime() + elevation.durationMinutes * 60 * 1_000
        );
        await transaction.insert(supportElevationPermissions).values(
          grant.permissionKeys.map((permissionKey) => ({
            requestId: elevation.id,
            permissionKey,
          }))
        );
        await transaction
          .update(supportElevationRequests)
          .set({
            status: 'approved',
            approvedByUserId: input.userId,
            approvedAt: now,
            expiresAt,
            decisionReason: reason,
            updatedAt: now,
            updatedByUserId: input.userId,
          })
          .where(eq(supportElevationRequests.id, elevation.id));
        status = 'approved';
      } else if (input.action === 'reject') {
        if (elevation.status !== 'requested') throw new SupportElevationError();
        await transaction
          .update(supportElevationRequests)
          .set({
            status: 'rejected',
            rejectedByUserId: input.userId,
            rejectedAt: now,
            decisionReason: reason,
            updatedAt: now,
            updatedByUserId: input.userId,
          })
          .where(eq(supportElevationRequests.id, elevation.id));
        status = 'rejected';
      } else {
        if (elevation.status !== 'approved') throw new SupportElevationError();
        await transaction
          .update(supportElevationRequests)
          .set({
            status: 'revoked',
            revokedByUserId: input.userId,
            revokedAt: now,
            updatedAt: now,
            updatedByUserId: input.userId,
          })
          .where(eq(supportElevationRequests.id, elevation.id));
        status = 'revoked';
      }
      const response = { requestId: elevation.id, status };
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: elevation.organizationId,
        targetType: 'support_elevation',
        targetId: elevation.id,
        action: `support.elevation_${status}`,
        requestId: input.requestId,
        beforeMetadata: { status: elevation.status },
        afterMetadata: { status, decisionReason: reason },
      });
      await enqueueSupportElevationEvent(transaction, {
        requestId: elevation.id,
        organizationId: elevation.organizationId,
        event: status,
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'support_elevation',
        resourceId: elevation.id,
      });
      return response;
    }
  );
}

async function assertNoOpenElevation(
  transaction: DatabaseTransaction,
  requesterUserId: string,
  organizationId: string
) {
  const rows = await transaction
    .select({ id: supportElevationRequests.id })
    .from(supportElevationRequests)
    .where(
      and(
        eq(supportElevationRequests.requesterUserId, requesterUserId),
        eq(supportElevationRequests.organizationId, organizationId),
        or(
          eq(supportElevationRequests.status, 'requested'),
          and(
            eq(supportElevationRequests.status, 'approved'),
            gt(supportElevationRequests.expiresAt, sql`current_timestamp`)
          )
        )
      )
    )
    .limit(1);
  if (rows[0]) throw new SupportElevationError('An open elevation already exists');
}

async function assertNoActiveApprovedElevation(
  transaction: DatabaseTransaction,
  requesterUserId: string,
  organizationId: string,
  excludedRequestId: string
) {
  const rows = await transaction
    .select({ id: supportElevationRequests.id })
    .from(supportElevationRequests)
    .where(
      and(
        eq(supportElevationRequests.requesterUserId, requesterUserId),
        eq(supportElevationRequests.organizationId, organizationId),
        eq(supportElevationRequests.status, 'approved'),
        gt(supportElevationRequests.expiresAt, sql`current_timestamp`),
        sql`${supportElevationRequests.id} <> ${excludedRequestId}`
      )
    )
    .limit(1);
  if (rows[0]) throw new SupportElevationError('An active elevation already exists');
}

async function lockElevationScope(
  transaction: DatabaseTransaction,
  userId: string,
  organizationId: string
) {
  await transaction.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`support:${userId}:${organizationId}`}, 0))`
  );
}

async function enqueueSupportElevationEvent(
  transaction: DatabaseTransaction,
  input: { requestId: string; organizationId: string; event: string }
) {
  await enqueueOutboxJob(transaction, {
    type: 'identity.support.elevation_changed',
    schemaVersion: 1,
    aggregateType: 'support_elevation',
    aggregateId: input.requestId,
    organizationId: input.organizationId,
    payload: input,
    idempotencyKey: `support-elevation:${input.requestId}:${input.event}`,
  });
}
