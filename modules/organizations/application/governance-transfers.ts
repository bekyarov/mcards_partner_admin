import {
  and,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Database, DatabaseTransaction } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import {
  findCurrentPlatformMembership,
  loadPlatformAuthorizationGrant,
} from '@/modules/identity-access/infrastructure/db/queries';
import {
  distributorLaunches,
  mCardsMappingSets,
} from '@/modules/integrations-mcards/infrastructure/db/schema';
import {
  loadBlockingTransferEntitlements,
} from '@/modules/program-config/application/entitlements';
import { entitlementGrants } from '@/modules/program-config/infrastructure/db/schema';
import { canonicalSha256 } from '@/platform/idempotency';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import { enqueueOutboxJob } from '@/platform/jobs';
import {
  canTransitionDistributorTransfer,
  type DistributorTransferStatus,
  OrganizationInvariantError,
  type TransferApprovalSide,
  transferReconciliationComponents,
  type TransferReconciliationComponent,
} from '../domain/organization';
import {
  distributorTransfers,
  organizationRelationships,
  organizations,
  transferApprovals,
  transferExecutionSnapshots,
  transferHistoryPolicies,
  transferPreflightChecks,
  transferReconciliationItems,
  transferStatusEvents,
} from '../infrastructure/db/schema';
import { reconcileTransferOwnedState } from './transfer-reconciliation';

export type PartnerTransferSummary = {
  id: string;
  distributorId: string;
  distributorName: string;
  sourcePartnerId: string;
  sourcePartnerName: string;
  targetPartnerId: string;
  targetPartnerName: string;
  status: DistributorTransferStatus;
  reason: string | null;
  requestedAt: string;
  scheduledFor: string | null;
  sourceDecision: 'approved' | 'rejected' | 'overridden' | null;
  targetDecision: 'approved' | 'rejected' | 'overridden' | null;
  reconciliationStatus:
    | 'not_started'
    | 'pending'
    | 'resolved'
    | 'action_required'
    | 'failed';
  providerWritesBlocked: boolean;
  reconciliationItems: Array<{
    component: string;
    status: string;
    blocksProviderWrites: boolean;
    details: Record<string, unknown>;
    lastErrorCode: string | null;
  }>;
};

export type PartnerTransferManagementModel = {
  partnerId: string;
  transfers: PartnerTransferSummary[];
  targetPartners: { id: string; name: string }[];
  permissions: { canRequest: boolean; canApprove: boolean };
};

export type PlatformTransferManagementModel = {
  canOverride: boolean;
  transfers: Array<PartnerTransferSummary & {
    failureCode: string | null;
  }>;
};

export type DistributorTransferHistoryModel = {
  distributorOrganizationId: string;
  transfers: Array<{
    id: string;
    sourcePartnerName: string;
    targetPartnerName: string;
    status: DistributorTransferStatus;
    requestedAt: string;
    effectiveAt: string | null;
    sourceRetainsHistoricalAccess: boolean;
    targetReceivesFullHistory: boolean;
    reconciliationStatus: string;
    providerWritesBlocked: boolean;
    events: Array<{
      fromStatus: DistributorTransferStatus | null;
      toStatus: DistributorTransferStatus;
      occurredAt: string;
      reason: string | null;
      errorCode: string | null;
    }>;
  }>;
};

const sourcePartner = alias(organizations, 'transfer_source_partner');
const targetPartner = alias(organizations, 'transfer_target_partner');
const distributor = alias(organizations, 'transfer_distributor');

export async function loadPartnerTransferManagement(
  database: Database,
  input: { userId: string; partnerOrganizationId: string; requestId: string }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.partnerOrganizationId,
      permissionKey: 'partner.governance.read',
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      if (context.selectedOrganization.type !== 'partner') {
        throw new OrganizationInvariantError('Partner organization required');
      }
      const permissionKeys = new Set(
        [context.directAccess, context.platformAccess].flatMap((grant) =>
          grant ? grant.permissionKeys : []
        )
      );
      const rows = await transaction
        .select({
          id: distributorTransfers.id,
          distributorId: distributorTransfers.distributorOrganizationId,
          distributorName: distributor.name,
          sourcePartnerId: distributorTransfers.sourcePartnerOrganizationId,
          sourcePartnerName: sourcePartner.name,
          targetPartnerId: distributorTransfers.targetPartnerOrganizationId,
          targetPartnerName: targetPartner.name,
          status: distributorTransfers.status,
          reason: distributorTransfers.reason,
          requestedAt: distributorTransfers.requestedAt,
          scheduledFor: distributorTransfers.scheduledFor,
          reconciliationStatus: distributorTransfers.reconciliationStatus,
          providerWritesBlocked: distributorTransfers.providerWritesBlocked,
        })
        .from(distributorTransfers)
        .innerJoin(
          distributor,
          eq(distributor.id, distributorTransfers.distributorOrganizationId)
        )
        .innerJoin(
          sourcePartner,
          eq(sourcePartner.id, distributorTransfers.sourcePartnerOrganizationId)
        )
        .innerJoin(
          targetPartner,
          eq(targetPartner.id, distributorTransfers.targetPartnerOrganizationId)
        )
        .where(
          or(
            eq(
              distributorTransfers.sourcePartnerOrganizationId,
              input.partnerOrganizationId
            ),
            eq(
              distributorTransfers.targetPartnerOrganizationId,
              input.partnerOrganizationId
            )
          )
        )
        .orderBy(desc(distributorTransfers.requestedAt))
        .limit(25);

      const approvals = rows.length
        ? await transaction
            .select({
              transferId: transferApprovals.transferId,
              side: transferApprovals.side,
              decision: transferApprovals.decision,
            })
            .from(transferApprovals)
            .where(inArray(transferApprovals.transferId, rows.map((row) => row.id)))
        : [];
      const decisions = new Map(
        approvals.map((approval) => [
          `${approval.transferId}:${approval.side}`,
          approval.decision,
        ])
      );
      const reconciliationRows = rows.length
        ? await transaction
            .select()
            .from(transferReconciliationItems)
            .where(
              inArray(
                transferReconciliationItems.transferId,
                rows.map(({ id }) => id)
              )
            )
        : [];
      const canRequest = permissionKeys.has('partner.governance.request_transfer');
      const targetRows = canRequest
        ? await transaction
            .select({ id: organizations.id, name: organizations.name })
            .from(organizations)
            .where(
              and(
                eq(organizations.type, 'partner'),
                eq(organizations.status, 'active'),
                ne(organizations.id, input.partnerOrganizationId)
              )
            )
            .orderBy(organizations.name)
        : [];
      return {
        partnerId: input.partnerOrganizationId,
        transfers: rows.map((row) => ({
          ...row,
          requestedAt: row.requestedAt.toISOString(),
          scheduledFor: row.scheduledFor?.toISOString() ?? null,
          sourceDecision: decisions.get(`${row.id}:source`) ?? null,
          targetDecision: decisions.get(`${row.id}:target`) ?? null,
          reconciliationItems: reconciliationRows
            .filter(({ transferId }) => transferId === row.id)
            .map((item) => ({
              component: item.component,
              status: item.status,
              blocksProviderWrites: item.blocksProviderWrites,
              details: item.details,
              lastErrorCode: item.lastErrorCode,
            })),
        })),
        targetPartners: targetRows,
        permissions: {
          canRequest,
          canApprove: permissionKeys.has('partner.governance.approve_transfer'),
        },
      } satisfies PartnerTransferManagementModel;
    }
  );
}

export async function loadDistributorTransferHistory(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.organization.read',
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      if (context.selectedOrganization.type !== 'distributor') {
        throw new OrganizationInvariantError('Distributor organization required');
      }
      const rows = await transaction
        .select({
          id: distributorTransfers.id,
          sourcePartnerName: sourcePartner.name,
          targetPartnerName: targetPartner.name,
          status: distributorTransfers.status,
          requestedAt: distributorTransfers.requestedAt,
          effectiveAt: transferHistoryPolicies.effectiveAt,
          sourceRetainsHistoricalAccess:
            transferHistoryPolicies.sourceRetainsHistoricalAccess,
          targetReceivesFullHistory:
            transferHistoryPolicies.targetReceivesFullHistory,
          reconciliationStatus: distributorTransfers.reconciliationStatus,
          providerWritesBlocked: distributorTransfers.providerWritesBlocked,
        })
        .from(distributorTransfers)
        .innerJoin(
          sourcePartner,
          eq(sourcePartner.id, distributorTransfers.sourcePartnerOrganizationId)
        )
        .innerJoin(
          targetPartner,
          eq(targetPartner.id, distributorTransfers.targetPartnerOrganizationId)
        )
        .innerJoin(
          transferHistoryPolicies,
          eq(transferHistoryPolicies.transferId, distributorTransfers.id)
        )
        .where(
          eq(
            distributorTransfers.distributorOrganizationId,
            input.distributorOrganizationId
          )
        )
        .orderBy(desc(distributorTransfers.requestedAt))
        .limit(25);
      const events = rows.length
        ? await transaction
            .select({
              transferId: transferStatusEvents.transferId,
              fromStatus: transferStatusEvents.fromStatus,
              toStatus: transferStatusEvents.toStatus,
              occurredAt: transferStatusEvents.occurredAt,
              reason: transferStatusEvents.reason,
              errorCode: transferStatusEvents.errorCode,
            })
            .from(transferStatusEvents)
            .where(
              inArray(
                transferStatusEvents.transferId,
                rows.map(({ id }) => id)
              )
            )
            .orderBy(transferStatusEvents.occurredAt)
        : [];
      return {
        distributorOrganizationId: input.distributorOrganizationId,
        transfers: rows.map((row) => ({
          ...row,
          requestedAt: row.requestedAt.toISOString(),
          effectiveAt: row.effectiveAt?.toISOString() ?? null,
          events: events
            .filter(({ transferId }) => transferId === row.id)
            .map((event) => ({
              fromStatus: event.fromStatus,
              toStatus: event.toStatus,
              occurredAt: event.occurredAt.toISOString(),
              reason: event.reason,
              errorCode: event.errorCode,
            })),
        })),
      } satisfies DistributorTransferHistoryModel;
    }
  );
}

export async function requestDistributorTransfer(
  database: Database,
  input: {
    userId: string;
    sourcePartnerOrganizationId: string;
    targetPartnerOrganizationId: string;
    distributorOrganizationId: string;
    reason?: string | null;
    sourceRetainsHistoricalAccess: boolean;
    targetReceivesFullHistory: boolean;
    scheduledFor?: Date | null;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const reason = input.reason?.trim() || null;
  if (reason && reason.length > 2_000) {
    throw new OrganizationInvariantError('Transfer reason is too long');
  }
  if (input.sourcePartnerOrganizationId === input.targetPartnerOrganizationId) {
    throw new OrganizationInvariantError('Target Partner must be different');
  }
  if (
    input.scheduledFor &&
    (input.scheduledFor.getTime() < Date.now() + 5 * 60 * 1_000 ||
      input.scheduledFor.getTime() > Date.now() + 90 * 24 * 60 * 60 * 1_000)
  ) {
    throw new OrganizationInvariantError(
      'Scheduled execution must be between five minutes and 90 days from now'
    );
  }
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.sourcePartnerOrganizationId,
      permissionKey: 'partner.governance.request_transfer',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== 'partner') {
        throw new OrganizationInvariantError('Partner organization required');
      }
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.sourcePartnerOrganizationId,
        operation: 'governance.transfer.request',
        key: input.idempotencyKey,
        request: {
          distributorOrganizationId: input.distributorOrganizationId,
          targetPartnerOrganizationId: input.targetPartnerOrganizationId,
          reason,
          sourceRetainsHistoricalAccess: input.sourceRetainsHistoricalAccess,
          targetReceivesFullHistory: input.targetReceivesFullHistory,
          scheduledFor: input.scheduledFor?.toISOString() ?? null,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed' || !claim.resourceId) {
          throw new OrganizationInvariantError('Transfer request is incomplete');
        }
        return { transferId: claim.resourceId, status: 'requested' as const };
      }

      await lockDistributor(transaction, input.distributorOrganizationId);
      const targetRows = await transaction
          .select({ id: organizations.id })
          .from(organizations)
          .where(
            and(
              eq(organizations.id, input.targetPartnerOrganizationId),
              eq(organizations.type, 'partner'),
              eq(organizations.status, 'active')
            )
          )
          .limit(1);
      const relationshipRows = await transaction
          .select({ id: organizationRelationships.id })
          .from(organizationRelationships)
          .where(currentGovernanceFor(
            input.distributorOrganizationId,
            input.sourcePartnerOrganizationId
          ))
          .limit(1)
          .for('update');
      if (!targetRows[0]) {
        throw new OrganizationInvariantError('Target Partner is not active');
      }
      if (!relationshipRows[0]) {
        throw new OrganizationInvariantError(
          'Source Partner does not currently govern this Distributor'
        );
      }
      const openTransferRows = await transaction
        .select({ id: distributorTransfers.id })
        .from(distributorTransfers)
        .where(
          and(
            eq(
              distributorTransfers.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            sql`${distributorTransfers.status} not in ('completed', 'cancelled')`
          )
        )
        .limit(1);
      if (openTransferRows[0]) {
        throw new OrganizationInvariantError(
          'Distributor already has an open transfer'
        );
      }

      const transferId = crypto.randomUUID();
      await transaction.insert(distributorTransfers).values({
        id: transferId,
        distributorOrganizationId: input.distributorOrganizationId,
        sourcePartnerOrganizationId: input.sourcePartnerOrganizationId,
        targetPartnerOrganizationId: input.targetPartnerOrganizationId,
        sourceRelationshipId: relationshipRows[0].id,
        requestedByUserId: input.userId,
        status: 'requested',
        reason,
        scheduledFor: input.scheduledFor ?? null,
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });
      await transaction.insert(transferHistoryPolicies).values({
        transferId,
        sourceRetainsHistoricalAccess: input.sourceRetainsHistoricalAccess,
        targetReceivesFullHistory: input.targetReceivesFullHistory,
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });
      const blockingEntitlements = await loadBlockingTransferEntitlements(
        transaction,
        { distributorOrganizationId: input.distributorOrganizationId }
      );
      await transaction.insert(transferPreflightChecks).values([
        {
          transferId,
          checkKey: 'current_governance',
          status: 'passed',
          blocking: true,
          details: { relationshipId: relationshipRows[0].id },
        },
        {
          transferId,
          checkKey: 'target_partner_active',
          status: 'passed',
          blocking: true,
          details: { targetPartnerOrganizationId: targetRows[0].id },
        },
        {
          transferId,
          checkKey: 'stable_distributor_identity',
          status: 'passed',
          blocking: true,
          details: { distributorOrganizationId: input.distributorOrganizationId },
        },
        {
          transferId,
          checkKey: 'entitlement_compatibility',
          status: blockingEntitlements.length > 0 ? 'blocked' : 'passed',
          blocking: true,
          details: {
            enabledRequiresReviewFeatureKeys: blockingEntitlements.map(
              ({ featureKey }) => featureKey
            ),
          },
        },
      ]);
      await recordStatusEvent(transaction, {
        transferId,
        fromStatus: null,
        toStatus: 'requested',
        actorUserId: input.userId,
        reason,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.sourcePartnerOrganizationId,
        targetType: 'distributor_transfer',
        targetId: transferId,
        action: 'governance.transfer_requested',
        requestId: input.requestId,
        afterMetadata: {
          distributorOrganizationId: input.distributorOrganizationId,
          sourcePartnerOrganizationId: input.sourcePartnerOrganizationId,
          targetPartnerOrganizationId: input.targetPartnerOrganizationId,
        },
      });
      await enqueueTransferNotification(transaction, {
        transferId,
        organizationId: input.sourcePartnerOrganizationId,
        event: 'requested',
      });
      const response = { transferId, status: 'requested' as const };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 201,
        responseEnvelope: response,
        resourceType: 'distributor_transfer',
        resourceId: transferId,
      });
      return response;
    }
  );
}

export async function decideDistributorTransfer(
  database: Database,
  input: {
    userId: string;
    partnerOrganizationId: string;
    transferId: string;
    action: 'approve' | 'reject' | 'cancel';
    reason?: string | null;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const reason = input.reason?.trim() || null;
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.partnerOrganizationId,
      permissionKey: 'partner.governance.approve_transfer',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== 'partner') {
        throw new OrganizationInvariantError('Partner organization required');
      }
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.partnerOrganizationId,
        operation: `governance.transfer.${input.action}`,
        key: input.idempotencyKey,
        request: { transferId: input.transferId, reason },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new OrganizationInvariantError('Transfer decision is incomplete');
        }
        return {
          transferId: input.transferId,
          status: (claim.responseEnvelope?.status ?? 'completed') as DistributorTransferStatus,
        };
      }

      const transferRows = await transaction
        .select()
        .from(distributorTransfers)
        .where(eq(distributorTransfers.id, input.transferId))
        .limit(1)
        .for('update');
      const transfer = transferRows[0];
      if (!transfer) throw new OrganizationInvariantError('Transfer not found');
      const side = transferSideForPartner(transfer, input.partnerOrganizationId);
      if (!side) throw new OrganizationInvariantError('Transfer not found');
      await lockDistributor(transaction, transfer.distributorOrganizationId);

      let finalStatus: DistributorTransferStatus;
      if (input.action === 'approve') {
        finalStatus = await approveTransfer(transaction, {
          transfer,
          side,
          userId: input.userId,
          reason,
        });
      } else {
        if (transfer.status === 'completed' || transfer.status === 'cancelled') {
          throw new OrganizationInvariantError('Transfer is already final');
        }
        if (input.action === 'reject') {
          const expectedStatus = side === 'source' ? 'requested' : 'source_approved';
          if (transfer.status !== expectedStatus) {
            throw new OrganizationInvariantError('Transfer rejection is not currently allowed');
          }
          await transaction.insert(transferApprovals).values({
            transferId: transfer.id,
            side,
            decision: 'rejected',
            decidedByUserId: input.userId,
            reason,
          });
        }
        await transitionTransfer(transaction, {
          transferId: transfer.id,
          from: transfer.status,
          to: 'cancelled',
          actorUserId: input.userId,
          reason: reason ?? (input.action === 'reject' ? 'Approval rejected' : 'Cancelled'),
          update: { cancelledAt: new Date() },
        });
        finalStatus = 'cancelled';
      }

      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.partnerOrganizationId,
        targetType: 'distributor_transfer',
        targetId: transfer.id,
        action:
          finalStatus === 'completed'
            ? 'governance.transfer_completed'
            : finalStatus === 'cancelled'
              ? 'governance.transfer_cancelled'
              : 'governance.transfer_approved',
        requestId: input.requestId,
        beforeMetadata: { status: transfer.status },
        afterMetadata: { status: finalStatus, side },
      });
      await enqueueTransferNotification(transaction, {
        transferId: transfer.id,
        organizationId: input.partnerOrganizationId,
        event: finalStatus,
      });
      const response = { transferId: transfer.id, status: finalStatus };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'distributor_transfer',
        resourceId: transfer.id,
      });
      return response;
    }
  );
}

export async function executeScheduledDistributorTransfer(
  database: Database,
  input: {
    transferId: string;
    targetPartnerOrganizationId: string;
    requestId: string;
  }
) {
  return database.transaction(async (transaction) => {
    await setTransferWorkerContext(
      transaction,
      input.targetPartnerOrganizationId,
      input.requestId
    );
    const rows = await transaction
      .select()
      .from(distributorTransfers)
      .where(
        and(
          eq(distributorTransfers.id, input.transferId),
          eq(
            distributorTransfers.targetPartnerOrganizationId,
            input.targetPartnerOrganizationId
          )
        )
      )
      .limit(1)
      .for('update');
    const transfer = rows[0];
    if (!transfer || transfer.status === 'cancelled') {
      return { status: 'cancelled' as const };
    }
    if (transfer.status === 'completed') {
      return { status: 'completed' as const };
    }
    if (transfer.status !== 'scheduled') {
      throw new OrganizationInvariantError(
        `Scheduled transfer is in ${transfer.status} state`
      );
    }
    await lockDistributor(transaction, transfer.distributorOrganizationId);
    await executeTransfer(transaction, transfer, null, 'scheduled');
    await appendAuditEvent(transaction, {
      actorType: 'worker',
      actorUserId: null,
      selectedOrganizationId: transfer.targetPartnerOrganizationId,
      accessPath: 'system',
      targetType: 'distributor_transfer',
      targetId: transfer.id,
      action: 'governance.transfer_completed',
      requestId: input.requestId,
      beforeMetadata: { status: 'scheduled' },
      afterMetadata: { status: 'completed' },
    });
    await enqueueTransferNotification(transaction, {
      transferId: transfer.id,
      organizationId: transfer.targetPartnerOrganizationId,
      event: 'completed',
    });
    return { status: 'completed' as const };
  });
}

export async function markScheduledDistributorTransferFailed(
  database: Database,
  input: {
    transferId: string;
    targetPartnerOrganizationId: string;
    requestId: string;
    errorCode: string;
  }
) {
  return database.transaction(async (transaction) => {
    await setTransferWorkerContext(
      transaction,
      input.targetPartnerOrganizationId,
      input.requestId
    );
    const rows = await transaction
      .select()
      .from(distributorTransfers)
      .where(
        and(
          eq(distributorTransfers.id, input.transferId),
          eq(
            distributorTransfers.targetPartnerOrganizationId,
            input.targetPartnerOrganizationId
          )
        )
      )
      .limit(1)
      .for('update');
    const transfer = rows[0];
    if (!transfer || transfer.status !== 'scheduled') return;
    await lockDistributor(transaction, transfer.distributorOrganizationId);
    const failedAt = new Date();
    await transitionTransfer(transaction, {
      transferId: transfer.id,
      from: 'scheduled',
      to: 'executing',
      actorUserId: null,
      reason: 'Final scheduled execution attempt started',
      update: { executionStartedAt: failedAt },
    });
    await transitionTransfer(transaction, {
      transferId: transfer.id,
      from: 'executing',
      to: 'failed',
      actorUserId: null,
      reason: 'Scheduled execution exhausted retries',
      update: {
        failedAt,
        failureCode: input.errorCode.slice(0, 100),
      },
    });
    await appendAuditEvent(transaction, {
      actorType: 'worker',
      actorUserId: null,
      selectedOrganizationId: transfer.targetPartnerOrganizationId,
      accessPath: 'system',
      targetType: 'distributor_transfer',
      targetId: transfer.id,
      action: 'governance.transfer_failed',
      requestId: input.requestId,
      beforeMetadata: { status: 'scheduled' },
      afterMetadata: {
        status: 'failed',
        failureCode: input.errorCode.slice(0, 100),
      },
    });
    await enqueueTransferNotification(transaction, {
      transferId: transfer.id,
      organizationId: transfer.targetPartnerOrganizationId,
      event: 'failed',
    });
  });
}

export async function loadPlatformTransferManagement(
  database: Database,
  input: { userId: string; requestId: string }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.governance.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const platformMembership = await findCurrentPlatformMembership(
        transaction,
        input.userId
      );
      if (!platformMembership) {
        throw new OrganizationInvariantError('Platform membership required');
      }
      const platformGrant = await loadPlatformAuthorizationGrant(
        transaction,
        platformMembership.membershipId
      );
      const rows = await transaction
        .select({
          id: distributorTransfers.id,
          distributorId: distributorTransfers.distributorOrganizationId,
          distributorName: distributor.name,
          sourcePartnerId: distributorTransfers.sourcePartnerOrganizationId,
          sourcePartnerName: sourcePartner.name,
          targetPartnerId: distributorTransfers.targetPartnerOrganizationId,
          targetPartnerName: targetPartner.name,
          status: distributorTransfers.status,
          reason: distributorTransfers.reason,
          requestedAt: distributorTransfers.requestedAt,
          scheduledFor: distributorTransfers.scheduledFor,
          failureCode: distributorTransfers.failureCode,
          reconciliationStatus: distributorTransfers.reconciliationStatus,
          providerWritesBlocked: distributorTransfers.providerWritesBlocked,
        })
        .from(distributorTransfers)
        .innerJoin(
          distributor,
          eq(distributor.id, distributorTransfers.distributorOrganizationId)
        )
        .innerJoin(
          sourcePartner,
          eq(sourcePartner.id, distributorTransfers.sourcePartnerOrganizationId)
        )
        .innerJoin(
          targetPartner,
          eq(targetPartner.id, distributorTransfers.targetPartnerOrganizationId)
        )
        .orderBy(desc(distributorTransfers.requestedAt))
        .limit(100);
      const approvals = rows.length
        ? await transaction
            .select({
              transferId: transferApprovals.transferId,
              side: transferApprovals.side,
              decision: transferApprovals.decision,
            })
            .from(transferApprovals)
            .where(inArray(transferApprovals.transferId, rows.map(({ id }) => id)))
        : [];
      const decisions = new Map(
        approvals.map((approval) => [
          `${approval.transferId}:${approval.side}`,
          approval.decision,
        ])
      );
      const reconciliationRows = rows.length
        ? await transaction
            .select()
            .from(transferReconciliationItems)
            .where(
              inArray(
                transferReconciliationItems.transferId,
                rows.map(({ id }) => id)
              )
            )
        : [];
      return {
        canOverride: platformGrant.permissionKeys.includes(
          'platform.governance.override_transfer'
        ),
        transfers: rows.map((row) => ({
          ...row,
          requestedAt: row.requestedAt.toISOString(),
          scheduledFor: row.scheduledFor?.toISOString() ?? null,
          sourceDecision: decisions.get(`${row.id}:source`) ?? null,
          targetDecision: decisions.get(`${row.id}:target`) ?? null,
          reconciliationItems: reconciliationRows
            .filter(({ transferId }) => transferId === row.id)
            .map((item) => ({
              component: item.component,
              status: item.status,
              blocksProviderWrites: item.blocksProviderWrites,
              details: item.details,
              lastErrorCode: item.lastErrorCode,
            })),
        })),
      } satisfies PlatformTransferManagementModel;
    }
  );
}

export async function overrideDistributorTransfer(
  database: Database,
  input: {
    userId: string;
    transferId: string;
    action: 'execute' | 'cancel' | 'retry';
    reason: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const reason = input.reason.trim();
  if (!reason || reason.length > 2_000) {
    throw new OrganizationInvariantError('Platform override reason is required');
  }
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.governance.override_transfer',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: null,
        operation: `governance.transfer.override_${input.action}`,
        key: input.idempotencyKey,
        request: { transferId: input.transferId, reason },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new OrganizationInvariantError('Transfer override is incomplete');
        }
        return {
          transferId: input.transferId,
          status: (claim.responseEnvelope?.status ?? 'completed') as DistributorTransferStatus,
        };
      }
      const rows = await transaction
        .select()
        .from(distributorTransfers)
        .where(eq(distributorTransfers.id, input.transferId))
        .limit(1)
        .for('update');
      const transfer = rows[0];
      if (!transfer) throw new OrganizationInvariantError('Transfer not found');
      await lockDistributor(transaction, transfer.distributorOrganizationId);
      const beforeStatus = transfer.status;
      let status: DistributorTransferStatus;

      if (input.action === 'cancel') {
        if (
          ![
            'requested',
            'source_approved',
            'target_approved',
            'scheduled',
            'failed',
          ].includes(transfer.status)
        ) {
          throw new OrganizationInvariantError('Transfer cannot be cancelled');
        }
        await transitionTransfer(transaction, {
          transferId: transfer.id,
          from: transfer.status,
          to: 'cancelled',
          actorUserId: input.userId,
          reason,
          update: {
            cancelledAt: new Date(),
            failedAt: null,
            failureCode: null,
          },
        });
        status = 'cancelled';
      } else if (input.action === 'retry') {
        if (transfer.status !== 'failed') {
          throw new OrganizationInvariantError('Only failed transfers can retry');
        }
        const availableAt = new Date();
        await transitionTransfer(transaction, {
          transferId: transfer.id,
          from: 'failed',
          to: 'scheduled',
          actorUserId: input.userId,
          reason,
          update: {
            scheduledFor: availableAt,
            executionStartedAt: null,
            failedAt: null,
            failureCode: null,
          },
        });
        await enqueueTransferExecution(transaction, {
          transfer,
          availableAt,
          executionKey: `retry:${claim.requestHash}`,
        });
        status = 'scheduled';
      } else {
        if (transfer.status === 'requested') {
          await recordPlatformOverrideApproval(
            transaction,
            transfer.id,
            input.userId,
            reason
          );
          await transitionTransfer(transaction, {
            transferId: transfer.id,
            from: 'requested',
            to: 'source_approved',
            actorUserId: input.userId,
            reason,
          });
          await transitionTransfer(transaction, {
            transferId: transfer.id,
            from: 'source_approved',
            to: 'target_approved',
            actorUserId: input.userId,
            reason,
          });
          status = await executeTransfer(
            transaction,
            transfer,
            input.userId,
            'target_approved'
          );
        } else if (transfer.status === 'source_approved') {
          await recordPlatformOverrideApproval(
            transaction,
            transfer.id,
            input.userId,
            reason
          );
          await transitionTransfer(transaction, {
            transferId: transfer.id,
            from: 'source_approved',
            to: 'target_approved',
            actorUserId: input.userId,
            reason,
          });
          status = await executeTransfer(
            transaction,
            transfer,
            input.userId,
            'target_approved'
          );
        } else if (
          transfer.status === 'target_approved' ||
          transfer.status === 'scheduled'
        ) {
          await recordPlatformOverrideApproval(
            transaction,
            transfer.id,
            input.userId,
            reason
          );
          status = await executeTransfer(
            transaction,
            transfer,
            input.userId,
            transfer.status
          );
        } else {
          throw new OrganizationInvariantError('Transfer cannot execute');
        }
      }

      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: transfer.targetPartnerOrganizationId,
        targetType: 'distributor_transfer',
        targetId: transfer.id,
        action: `governance.transfer_override_${input.action}`,
        requestId: input.requestId,
        beforeMetadata: { status: beforeStatus },
        afterMetadata: { status, reason },
      });
      await enqueueTransferNotification(transaction, {
        transferId: transfer.id,
        organizationId: transfer.targetPartnerOrganizationId,
        event: `override_${status}`,
      });
      const response = { transferId: transfer.id, status };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'distributor_transfer',
        resourceId: transfer.id,
      });
      return response;
    }
  );
}

export async function resolveTransferReconciliation(
  database: Database,
  input: {
    userId: string;
    transferId: string;
    component: TransferReconciliationComponent;
    reason: string;
    evidenceReference: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const reason = input.reason.trim();
  const evidenceReference = input.evidenceReference.trim();
  if (
    !transferReconciliationComponents.includes(input.component)
    || !reason
    || reason.length > 2_000
    || !evidenceReference
    || evidenceReference.length > 500
  ) {
    throw new OrganizationInvariantError(
      'Reconciliation closure evidence is required'
    );
  }
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.governance.override_transfer',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: null,
        operation: 'governance.transfer.resolve_reconciliation',
        key: input.idempotencyKey,
        request: {
          transferId: input.transferId,
          component: input.component,
          reason,
          evidenceReference,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new OrganizationInvariantError(
            'Reconciliation resolution is incomplete'
          );
        }
        return claim.responseEnvelope!;
      }
      const transfers = await transaction
        .select()
        .from(distributorTransfers)
        .where(eq(distributorTransfers.id, input.transferId))
        .limit(1)
        .for('update');
      const transfer = transfers[0];
      if (!transfer || transfer.status !== 'completed') {
        throw new OrganizationInvariantError(
          'Only a completed transfer can be reconciled'
        );
      }
      const items = await transaction
        .select()
        .from(transferReconciliationItems)
        .where(
          and(
            eq(transferReconciliationItems.transferId, transfer.id),
            eq(transferReconciliationItems.component, input.component)
          )
        )
        .limit(1)
        .for('update');
      const item = items[0];
      if (!item) {
        throw new OrganizationInvariantError(
          'Transfer reconciliation item was not found'
        );
      }
      const resolvedAt = new Date();
      if (item.status !== 'resolved') {
        await transaction
          .update(transferReconciliationItems)
          .set({
            status: 'resolved',
            blocksProviderWrites: false,
            attemptCount: item.attemptCount + 1,
            details: sql`${transferReconciliationItems.details} || ${{
              closureReason: reason,
              evidenceReference,
              resolvedByUserId: input.userId,
            }}::jsonb`,
            checkedAt: resolvedAt,
            resolvedAt,
            lastErrorCode: null,
          })
          .where(
            and(
              eq(transferReconciliationItems.transferId, transfer.id),
              eq(transferReconciliationItems.component, input.component)
            )
          );
      }
      const remaining = await transaction
        .select({ component: transferReconciliationItems.component })
        .from(transferReconciliationItems)
        .where(
          and(
            eq(transferReconciliationItems.transferId, transfer.id),
            ne(transferReconciliationItems.status, 'resolved'),
            eq(transferReconciliationItems.blocksProviderWrites, true)
          )
        );
      const reconciled = remaining.length === 0;
      await transaction
        .update(distributorTransfers)
        .set({
          reconciliationStatus: reconciled ? 'resolved' : 'action_required',
          providerWritesBlocked: !reconciled,
          reconciledAt: reconciled ? resolvedAt : null,
          updatedAt: resolvedAt,
          updatedByUserId: input.userId,
        })
        .where(eq(distributorTransfers.id, transfer.id));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: transfer.distributorOrganizationId,
        targetType: 'transfer_reconciliation',
        targetId: transfer.id,
        action: 'governance.transfer_reconciliation_resolved',
        requestId: input.requestId,
        beforeMetadata: {
          component: input.component,
          status: item.status,
        },
        afterMetadata: {
          component: input.component,
          status: 'resolved',
          reason,
          evidenceReference,
          transferReconciled: reconciled,
        },
      });
      const response = {
        transferId: transfer.id,
        component: input.component,
        status: 'resolved' as const,
        transferReconciled: reconciled,
      };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'transfer_reconciliation',
        resourceId: transfer.id,
      });
      return response;
    }
  );
}

async function approveTransfer(
  transaction: DatabaseTransaction,
  input: {
    transfer: typeof distributorTransfers.$inferSelect;
    side: Exclude<TransferApprovalSide, 'platform'>;
    userId: string;
    reason: string | null;
  }
) {
  const expectedStatus = input.side === 'source' ? 'requested' : 'source_approved';
  if (input.transfer.status !== expectedStatus) {
    throw new OrganizationInvariantError(
      `${input.side === 'source' ? 'Source' : 'Target'} approval is not currently allowed`
    );
  }
  await transaction.insert(transferApprovals).values({
    transferId: input.transfer.id,
    side: input.side,
    decision: 'approved',
    decidedByUserId: input.userId,
    reason: input.reason,
  });
  const approvedStatus = input.side === 'source' ? 'source_approved' : 'target_approved';
  await transitionTransfer(transaction, {
    transferId: input.transfer.id,
    from: input.transfer.status,
    to: approvedStatus,
    actorUserId: input.userId,
    reason: input.reason,
  });
  if (input.side === 'source') return approvedStatus;
  await freezeTransferInputs(
    transaction,
    input.transfer,
    input.userId
  );
  await rerunBlockingPreflight(transaction, input.transfer);
  if (
    input.transfer.scheduledFor &&
    input.transfer.scheduledFor.getTime() > Date.now()
  ) {
    await transitionTransfer(transaction, {
      transferId: input.transfer.id,
      from: 'target_approved',
      to: 'scheduled',
      actorUserId: input.userId,
      update: { scheduledFor: input.transfer.scheduledFor },
    });
    await enqueueTransferExecution(transaction, {
      transfer: input.transfer,
      availableAt: input.transfer.scheduledFor,
      executionKey: 'initial',
    });
    return 'scheduled';
  }
  return executeTransfer(
    transaction,
    input.transfer,
    input.userId,
    'target_approved'
  );
}

async function executeTransfer(
  transaction: DatabaseTransaction,
  transfer: typeof distributorTransfers.$inferSelect,
  actorUserId: string | null,
  fromStatus: Extract<
    DistributorTransferStatus,
    'target_approved' | 'scheduled' | 'failed'
  >
) {
  await freezeTransferInputs(transaction, transfer, actorUserId);
  await rerunBlockingPreflight(transaction, transfer);
  const relationshipRows = await transaction
    .select({
      id: organizationRelationships.id,
      validFrom: organizationRelationships.validFrom,
    })
    .from(organizationRelationships)
    .where(
      and(
        eq(organizationRelationships.id, transfer.sourceRelationshipId),
        currentGovernanceFor(
          transfer.distributorOrganizationId,
          transfer.sourcePartnerOrganizationId
        )
      )
    )
    .limit(1)
    .for('update');
  if (!relationshipRows[0]) {
    throw new OrganizationInvariantError('Source governance changed during transfer');
  }
  const targetRows = await transaction
    .select({ id: organizations.id })
    .from(organizations)
    .where(
      and(
        eq(organizations.id, transfer.targetPartnerOrganizationId),
        eq(organizations.type, 'partner'),
        eq(organizations.status, 'active')
      )
    )
    .limit(1)
    .for('update');
  if (!targetRows[0]) {
    throw new OrganizationInvariantError('Target Partner is no longer active');
  }
  const blockingChecks = await transaction
    .select({ id: transferPreflightChecks.id })
    .from(transferPreflightChecks)
    .where(
      and(
        eq(transferPreflightChecks.transferId, transfer.id),
        eq(transferPreflightChecks.blocking, true),
        eq(transferPreflightChecks.status, 'blocked')
      )
    )
    .limit(1);
  if (blockingChecks[0]) {
    throw new OrganizationInvariantError('Transfer preflight is blocked');
  }

  const effectiveAt = new Date(
    Math.max(
      Date.now(),
      relationshipRows[0].validFrom.getTime() + 1
    )
  );
  await transitionTransfer(transaction, {
    transferId: transfer.id,
    from: fromStatus,
    to: 'executing',
    actorUserId,
    update: { executionStartedAt: effectiveAt },
  });
  await transaction
    .update(organizationRelationships)
    .set({
      status: 'ended',
      validUntil: effectiveAt,
      endedAt: effectiveAt,
      updatedAt: effectiveAt,
      updatedByUserId: actorUserId,
    })
    .where(eq(organizationRelationships.id, transfer.sourceRelationshipId));
  const completedRelationshipId = crypto.randomUUID();
  await transaction.insert(organizationRelationships).values({
    id: completedRelationshipId,
    type: 'governs',
    parentOrganizationId: transfer.targetPartnerOrganizationId,
    childOrganizationId: transfer.distributorOrganizationId,
    status: 'active',
    validFrom: effectiveAt,
    createdByUserId: actorUserId,
    updatedByUserId: actorUserId,
  });
  await transaction
    .update(transferHistoryPolicies)
    .set({
      effectiveAt,
      updatedAt: effectiveAt,
      updatedByUserId: actorUserId,
    })
    .where(eq(transferHistoryPolicies.transferId, transfer.id));
  await reconcileTransferOwnedState(transaction, {
    transferId: transfer.id,
    distributorOrganizationId: transfer.distributorOrganizationId,
    sourcePartnerOrganizationId: transfer.sourcePartnerOrganizationId,
    targetPartnerOrganizationId: transfer.targetPartnerOrganizationId,
    effectiveAt,
    actorUserId,
  });
  await transitionTransfer(transaction, {
    transferId: transfer.id,
    from: 'executing',
    to: 'completed',
    actorUserId,
    update: { completedAt: effectiveAt, completedRelationshipId },
  });
  await enqueueOutboxJob(transaction, {
    type: 'organization.distributor.transferred',
    schemaVersion: 1,
    aggregateType: 'distributor_transfer',
    aggregateId: transfer.id,
    organizationId: transfer.distributorOrganizationId,
    payload: {
      transferId: transfer.id,
      distributorOrganizationId: transfer.distributorOrganizationId,
      sourcePartnerOrganizationId: transfer.sourcePartnerOrganizationId,
      targetPartnerOrganizationId: transfer.targetPartnerOrganizationId,
      effectiveAt: effectiveAt.toISOString(),
    },
    idempotencyKey: `governance-transfer:${transfer.id}:completed`,
  });
  return 'completed' as const;
}

async function freezeTransferInputs(
  transaction: DatabaseTransaction,
  transfer: typeof distributorTransfers.$inferSelect,
  actorUserId: string | null
) {
  const existing = await transaction
    .select({ transferId: transferExecutionSnapshots.transferId })
    .from(transferExecutionSnapshots)
    .where(eq(transferExecutionSnapshots.transferId, transfer.id))
    .limit(1);
  if (existing[0]) return;

  const snapshot = await buildTransferSnapshot(transaction, transfer);
  const frozenAt = new Date();
  await transaction.insert(transferExecutionSnapshots).values({
    transferId: transfer.id,
    sourceRelationshipId: transfer.sourceRelationshipId,
    snapshotHash: await canonicalSha256(snapshot),
    snapshot,
    frozenAt,
    frozenByUserId: actorUserId,
  });
  await transaction
    .update(distributorTransfers)
    .set({
      snapshotFrozenAt: frozenAt,
      updatedAt: frozenAt,
      updatedByUserId: actorUserId,
    })
    .where(
      and(
        eq(distributorTransfers.id, transfer.id),
        isNull(distributorTransfers.snapshotFrozenAt)
      )
    );
}

async function buildTransferSnapshot(
  transaction: DatabaseTransaction,
  transfer: typeof distributorTransfers.$inferSelect
) {
  const grants = await transaction
    .select({
      id: entitlementGrants.id,
      featureKey: entitlementGrants.featureKey,
      status: entitlementGrants.status,
      transferBehavior: entitlementGrants.transferBehavior,
      constraintHash: entitlementGrants.constraintHash,
      validFrom: entitlementGrants.validFrom,
      validUntil: entitlementGrants.validUntil,
    })
    .from(entitlementGrants)
    .where(
      and(
        eq(
          entitlementGrants.subjectOrganizationId,
          transfer.distributorOrganizationId
        ),
        ne(entitlementGrants.status, 'revoked')
      )
    )
    .orderBy(entitlementGrants.id);
  const entitlementInputs = grants.map((grant) => ({
    ...grant,
    validFrom: grant.validFrom.toISOString(),
    validUntil: grant.validUntil?.toISOString() ?? null,
  }));
  const mappingSets = await transaction
    .select({ id: mCardsMappingSets.id, status: mCardsMappingSets.status })
    .from(mCardsMappingSets)
    .where(
      eq(
        mCardsMappingSets.distributorOrganizationId,
        transfer.distributorOrganizationId
      )
    )
    .orderBy(mCardsMappingSets.id);
  const launch = await transaction
    .select({
      state: distributorLaunches.state,
      activeMappingSetId: distributorLaunches.activeMappingSetId,
      readinessVersion: distributorLaunches.readinessVersion,
    })
    .from(distributorLaunches)
    .where(
      eq(
        distributorLaunches.distributorOrganizationId,
        transfer.distributorOrganizationId
      )
    )
    .limit(1);
  return {
    distributorOrganizationId: transfer.distributorOrganizationId,
    sourcePartnerOrganizationId: transfer.sourcePartnerOrganizationId,
    targetPartnerOrganizationId: transfer.targetPartnerOrganizationId,
    sourceRelationshipId: transfer.sourceRelationshipId,
    scheduledFor: transfer.scheduledFor?.toISOString() ?? null,
    entitlementInputs,
    entitlementFingerprint: await canonicalSha256(entitlementInputs),
    mappingSets,
    launch: launch[0] ?? null,
  };
}

async function rerunBlockingPreflight(
  transaction: DatabaseTransaction,
  transfer: typeof distributorTransfers.$inferSelect
) {
  const relationshipRows = await transaction
    .select({ id: organizationRelationships.id })
    .from(organizationRelationships)
    .where(
      and(
        eq(organizationRelationships.id, transfer.sourceRelationshipId),
        currentGovernanceFor(
          transfer.distributorOrganizationId,
          transfer.sourcePartnerOrganizationId
        )
      )
    )
    .limit(1);
  const targetRows = await transaction
    .select({ id: organizations.id })
    .from(organizations)
    .where(
      and(
        eq(organizations.id, transfer.targetPartnerOrganizationId),
        eq(organizations.type, 'partner'),
        eq(organizations.status, 'active')
      )
    )
    .limit(1);
  const blockingEntitlements = await loadBlockingTransferEntitlements(
    transaction,
    { distributorOrganizationId: transfer.distributorOrganizationId }
  );
  const snapshots = await transaction
    .select({ snapshot: transferExecutionSnapshots.snapshot })
    .from(transferExecutionSnapshots)
    .where(eq(transferExecutionSnapshots.transferId, transfer.id))
    .limit(1);
  const currentSnapshot = await buildTransferSnapshot(transaction, transfer);
  const frozenFingerprint =
    typeof snapshots[0]?.snapshot.entitlementFingerprint === 'string'
      ? snapshots[0].snapshot.entitlementFingerprint
      : null;
  const currentFingerprint = currentSnapshot.entitlementFingerprint;
  const checks = [
    {
      checkKey: 'current_governance',
      status: relationshipRows[0] ? 'passed' as const : 'blocked' as const,
      details: {
        expectedRelationshipId: transfer.sourceRelationshipId,
        found: Boolean(relationshipRows[0]),
      },
    },
    {
      checkKey: 'target_partner_active',
      status: targetRows[0] ? 'passed' as const : 'blocked' as const,
      details: {
        targetPartnerOrganizationId: transfer.targetPartnerOrganizationId,
        active: Boolean(targetRows[0]),
      },
    },
    {
      checkKey: 'entitlement_compatibility',
      status:
        blockingEntitlements.length > 0
          ? 'blocked' as const
          : 'passed' as const,
      details: {
        enabledRequiresReviewFeatureKeys: blockingEntitlements.map(
          ({ featureKey }) => featureKey
        ),
      },
    },
    {
      checkKey: 'approved_snapshot_drift',
      status:
        frozenFingerprint === currentFingerprint
          ? 'passed' as const
          : 'blocked' as const,
      details: {
        frozenFingerprint,
        currentFingerprint,
      },
    },
  ];
  for (const check of checks) {
    await transaction
      .insert(transferPreflightChecks)
      .values({
        transferId: transfer.id,
        blocking: true,
        checkedAt: new Date(),
        ...check,
      })
      .onConflictDoUpdate({
        target: [
          transferPreflightChecks.transferId,
          transferPreflightChecks.checkKey,
        ],
        set: {
          status: check.status,
          details: check.details,
          checkedAt: new Date(),
        },
      });
  }
  if (checks.some(({ status }) => status === 'blocked')) {
    throw new OrganizationInvariantError(
      'Transfer preflight changed after approval'
    );
  }
}

function currentGovernanceFor(distributorId: string, partnerId: string) {
  return and(
    eq(organizationRelationships.childOrganizationId, distributorId),
    eq(organizationRelationships.parentOrganizationId, partnerId),
    eq(organizationRelationships.type, 'governs'),
    eq(organizationRelationships.status, 'active'),
    lte(organizationRelationships.validFrom, sql`current_timestamp`),
    or(
      isNull(organizationRelationships.validUntil),
      gt(organizationRelationships.validUntil, sql`current_timestamp`)
    )
  )!;
}

async function lockDistributor(
  transaction: DatabaseTransaction,
  distributorOrganizationId: string
) {
  await transaction.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${distributorOrganizationId}, 0))`
  );
}

async function setTransferWorkerContext(
  transaction: DatabaseTransaction,
  organizationId: string,
  requestId: string
) {
  await transaction.execute(sql`
    select
      set_config('app.user_id', '', true),
      set_config('app.selected_organization_id', ${organizationId}, true),
      set_config('app.request_id', ${requestId}, true),
      set_config('app.access_path', 'system', true)
  `);
}

function transferSideForPartner(
  transfer: typeof distributorTransfers.$inferSelect,
  partnerOrganizationId: string
): Exclude<TransferApprovalSide, 'platform'> | null {
  if (transfer.sourcePartnerOrganizationId === partnerOrganizationId) return 'source';
  if (transfer.targetPartnerOrganizationId === partnerOrganizationId) return 'target';
  return null;
}

async function recordPlatformOverrideApproval(
  transaction: DatabaseTransaction,
  transferId: string,
  userId: string,
  reason: string
) {
  await transaction
    .insert(transferApprovals)
    .values({
      transferId,
      side: 'platform',
      decision: 'overridden',
      decidedByUserId: userId,
      reason,
    })
    .onConflictDoNothing();
}

async function transitionTransfer(
  transaction: DatabaseTransaction,
  input: {
    transferId: string;
    from: DistributorTransferStatus;
    to: DistributorTransferStatus;
    actorUserId: string | null;
    reason?: string | null;
    update?: Partial<typeof distributorTransfers.$inferInsert>;
  }
) {
  if (!canTransitionDistributorTransfer(input.from, input.to)) {
    throw new OrganizationInvariantError(
      `Cannot change transfer from ${input.from} to ${input.to}`
    );
  }
  const changed = await transaction
    .update(distributorTransfers)
    .set({
      ...input.update,
      status: input.to,
      updatedAt: sql`current_timestamp`,
      updatedByUserId: input.actorUserId,
    })
    .where(
      and(
        eq(distributorTransfers.id, input.transferId),
        eq(distributorTransfers.status, input.from)
      )
    )
    .returning({ id: distributorTransfers.id });
  if (!changed[0]) throw new OrganizationInvariantError('Transfer state changed');
  await recordStatusEvent(transaction, {
    transferId: input.transferId,
    fromStatus: input.from,
    toStatus: input.to,
    actorUserId: input.actorUserId,
    reason: input.reason,
  });
}

async function recordStatusEvent(
  transaction: DatabaseTransaction,
  input: {
    transferId: string;
    fromStatus: DistributorTransferStatus | null;
    toStatus: DistributorTransferStatus;
    actorUserId: string | null;
    reason?: string | null;
  }
) {
  await transaction.insert(transferStatusEvents).values(input);
}

async function enqueueTransferNotification(
  transaction: DatabaseTransaction,
  input: { transferId: string; organizationId: string; event: string }
) {
  await enqueueOutboxJob(transaction, {
    type: 'organization.distributor.transfer_notification',
    schemaVersion: 1,
    aggregateType: 'distributor_transfer',
    aggregateId: input.transferId,
    organizationId: input.organizationId,
    payload: { transferId: input.transferId, event: input.event },
    idempotencyKey: `governance-transfer:${input.transferId}:notification:${input.event}`,
  });
}

async function enqueueTransferExecution(
  transaction: DatabaseTransaction,
  input: {
    transfer: typeof distributorTransfers.$inferSelect;
    availableAt: Date;
    executionKey: string;
  }
) {
  await enqueueOutboxJob(transaction, {
    type: 'organization.distributor.transfer_execute',
    schemaVersion: 1,
    aggregateType: 'distributor_transfer',
    aggregateId: input.transfer.id,
    organizationId: input.transfer.targetPartnerOrganizationId,
    payload: {
      transferId: input.transfer.id,
      targetPartnerOrganizationId: input.transfer.targetPartnerOrganizationId,
    },
    idempotencyKey: `governance-transfer:${input.transfer.id}:execute:${input.executionKey}`,
    availableAt: input.availableAt,
    maxAttempts: 8,
  });
}
