import { and, asc, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { users } from '@/lib/db/schema/auth';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import type { OrganizationType } from '@/modules/organizations/domain/organization';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import { enqueueOutboxJob } from '@/platform/jobs';
import { outboxJobs } from '@/platform/jobs/infrastructure/db/schema';
import type { InvitationTokenService } from '@/platform/security/invitation-token';
import { InvitationInvariantError } from '../../domain/invitation';
import {
  invitationBatchRowDistributors,
  invitationBatchRows,
  invitationBatches,
  invitations,
} from '../../infrastructure/db/invitation-schema';
import { roleTemplates } from '../../infrastructure/db/schema';
import { withAuthorizedRequest } from '../request-context';

export type InvitationDeliveryStatus =
  | 'not_queued'
  | 'pending'
  | 'processing'
  | 'succeeded'
  | 'failed'
  | 'cancelled';

export type InvitationBatchHistoryModel = {
  batch: {
    id: string;
    status: string;
    source: string;
    requestedByName: string | null;
    requestedByEmail: string;
    totalRows: number;
    createdCount: number;
    skippedCount: number;
    failedCount: number;
    createdAt: string;
    submittedAt: string | null;
    completedAt: string | null;
  };
  rows: Array<{
    id: string;
    rowNumber: number;
    email: string;
    roleName: string | null;
    accessScopeType: string | null;
    distributorNames: string[];
    preflightStatus: string;
    decision: string | null;
    resultStatus: string;
    invitationId: string | null;
    invitationStatus: string | null;
    invitationExpiresAt: string | null;
    errorCode: string | null;
    errorDetail: string | null;
    deliveryStatus: InvitationDeliveryStatus;
    deliveryAttemptCount: number;
    deliveryErrorCode: string | null;
    retryable: boolean;
  }>;
  retryableCount: number;
};

export async function loadInvitationBatchHistory(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    organizationType: OrganizationType;
    batchId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: `${input.organizationType}.members.read`,
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      if (context.selectedOrganization.type !== input.organizationType) {
        throw new InvitationInvariantError('Invitation batch not found');
      }
      const batches = await transaction
        .select({
          id: invitationBatches.id,
          status: invitationBatches.status,
          source: invitationBatches.source,
          requestedByName: users.name,
          requestedByEmail: users.email,
          totalRows: invitationBatches.totalRows,
          createdCount: invitationBatches.createdCount,
          skippedCount: invitationBatches.skippedCount,
          failedCount: invitationBatches.failedCount,
          createdAt: invitationBatches.createdAt,
          submittedAt: invitationBatches.submittedAt,
          completedAt: invitationBatches.completedAt,
        })
        .from(invitationBatches)
        .innerJoin(users, eq(users.id, invitationBatches.requestedByUserId))
        .where(
          and(
            eq(invitationBatches.id, input.batchId),
            eq(invitationBatches.organizationId, input.organizationId)
          )
        )
        .limit(1);
      const batch = batches[0];
      if (!batch) throw new InvitationInvariantError('Invitation batch not found');

      const rows = await transaction
        .select({
          id: invitationBatchRows.id,
          rowNumber: invitationBatchRows.rowNumber,
          email: invitationBatchRows.normalizedEmail,
          rawEmail: invitationBatchRows.rawEmail,
          roleName: roleTemplates.name,
          accessScopeType: invitationBatchRows.accessScopeType,
          preflightStatus: invitationBatchRows.preflightStatus,
          decision: invitationBatchRows.decision,
          resultStatus: invitationBatchRows.resultStatus,
          invitationId: invitationBatchRows.invitationId,
          invitationStatus: invitations.status,
          invitationExpiresAt: invitations.expiresAt,
          errorCode: invitationBatchRows.errorCode,
          errorDetail: invitationBatchRows.errorDetail,
        })
        .from(invitationBatchRows)
        .leftJoin(roleTemplates, eq(roleTemplates.id, invitationBatchRows.roleTemplateId))
        .leftJoin(invitations, eq(invitations.id, invitationBatchRows.invitationId))
        .where(eq(invitationBatchRows.batchId, batch.id))
        .orderBy(asc(invitationBatchRows.rowNumber));
      const rowIds = rows.map(({ id }) => id);
      const invitationIds = rows.flatMap(({ invitationId }) =>
        invitationId ? [invitationId] : []
      );
      const scopeRows = rowIds.length
        ? await transaction
            .select({
              rowId: invitationBatchRowDistributors.batchRowId,
              distributorName: organizations.name,
            })
            .from(invitationBatchRowDistributors)
            .innerJoin(
              organizations,
              eq(
                organizations.id,
                invitationBatchRowDistributors.distributorOrganizationId
              )
            )
            .where(inArray(invitationBatchRowDistributors.batchRowId, rowIds))
            .orderBy(organizations.name)
        : [];
      const jobs = invitationIds.length
        ? await transaction
            .select({
              invitationId: outboxJobs.aggregateId,
              status: outboxJobs.status,
              attemptCount: outboxJobs.attemptCount,
              errorCode: outboxJobs.lastErrorCode,
              createdAt: outboxJobs.createdAt,
            })
            .from(outboxJobs)
            .where(
              and(
                eq(outboxJobs.type, 'identity.invitation.deliver'),
                eq(outboxJobs.aggregateType, 'invitation'),
                inArray(outboxJobs.aggregateId, invitationIds)
              )
            )
            .orderBy(desc(outboxJobs.createdAt))
        : [];

      const scopes = new Map<string, string[]>();
      for (const scope of scopeRows) {
        scopes.set(scope.rowId, [
          ...(scopes.get(scope.rowId) ?? []),
          scope.distributorName,
        ]);
      }
      const latestJobs = new Map<string, (typeof jobs)[number]>();
      for (const job of jobs) {
        if (!latestJobs.has(job.invitationId)) latestJobs.set(job.invitationId, job);
      }
      const now = Date.now();
      const mappedRows: InvitationBatchHistoryModel['rows'] = rows.map((row) => {
        const job = row.invitationId ? latestJobs.get(row.invitationId) : undefined;
        const deliveryStatus = mapDeliveryStatus(job?.status);
        return {
          id: row.id,
          rowNumber: row.rowNumber,
          email: row.email ?? row.rawEmail,
          roleName: row.roleName,
          accessScopeType: row.accessScopeType,
          distributorNames: scopes.get(row.id) ?? [],
          preflightStatus: row.preflightStatus,
          decision: row.decision,
          resultStatus: row.resultStatus,
          invitationId: row.invitationId,
          invitationStatus: row.invitationStatus,
          invitationExpiresAt: row.invitationExpiresAt?.toISOString() ?? null,
          errorCode: row.errorCode,
          errorDetail: row.errorDetail,
          deliveryStatus,
          deliveryAttemptCount: job?.attemptCount ?? 0,
          deliveryErrorCode: job?.errorCode ?? null,
          retryable:
            job?.status === 'dead_letter' &&
            row.invitationStatus === 'pending' &&
            (row.invitationExpiresAt?.getTime() ?? 0) > now,
        };
      });
      return {
        batch: {
          ...batch,
          createdAt: batch.createdAt.toISOString(),
          submittedAt: batch.submittedAt?.toISOString() ?? null,
          completedAt: batch.completedAt?.toISOString() ?? null,
        },
        rows: mappedRows,
        retryableCount: mappedRows.filter(({ retryable }) => retryable).length,
      } satisfies InvitationBatchHistoryModel;
    }
  );
}

export async function retryInvitationBatchDeliveries(
  database: Database,
  tokenService: InvitationTokenService,
  input: {
    userId: string;
    organizationId: string;
    organizationType: OrganizationType;
    batchId: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: `${input.organizationType}.members.invite`,
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== input.organizationType) {
        throw new InvitationInvariantError('Invitation batch not found');
      }
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.organizationId,
        operation: 'invitation_batch.retry_delivery',
        key: input.idempotencyKey,
        request: { batchId: input.batchId },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new InvitationInvariantError('Batch retry is incomplete');
        }
        return {
          batchId: input.batchId,
          retried: Number(claim.responseEnvelope?.retried ?? 0),
        };
      }

      const batches = await transaction
        .select({ id: invitationBatches.id })
        .from(invitationBatches)
        .where(
          and(
            eq(invitationBatches.id, input.batchId),
            eq(invitationBatches.organizationId, input.organizationId)
          )
        )
        .limit(1)
        .for('update');
      if (!batches[0]) throw new InvitationInvariantError('Invitation batch not found');

      const invitationRows = await transaction
        .select({
          id: invitations.id,
          tokenVersion: invitations.tokenVersion,
          expiresAt: invitations.expiresAt,
        })
        .from(invitations)
        .where(
          and(
            eq(invitations.batchId, input.batchId),
            eq(invitations.organizationId, input.organizationId),
            eq(invitations.status, 'pending'),
            gt(invitations.expiresAt, sql`current_timestamp`)
          )
        )
        .for('update');
      const invitationIds = invitationRows.map(({ id }) => id);
      const deliveryJobs = invitationIds.length
        ? await transaction
            .select({
              invitationId: outboxJobs.aggregateId,
              status: outboxJobs.status,
              createdAt: outboxJobs.createdAt,
            })
            .from(outboxJobs)
            .where(
              and(
                eq(outboxJobs.type, 'identity.invitation.deliver'),
                eq(outboxJobs.aggregateType, 'invitation'),
                inArray(outboxJobs.aggregateId, invitationIds)
              )
            )
            .orderBy(desc(outboxJobs.createdAt))
        : [];
      const latestJobs = new Map<string, (typeof deliveryJobs)[number]>();
      for (const job of deliveryJobs) {
        if (!latestJobs.has(job.invitationId)) latestJobs.set(job.invitationId, job);
      }
      const eligible = invitationRows.filter(
        ({ id }) => latestJobs.get(id)?.status === 'dead_letter'
      );

      for (const invitation of eligible) {
        const tokenVersion = invitation.tokenVersion + 1;
        const token = await tokenService.issue(invitation.id, tokenVersion);
        await transaction
          .update(invitations)
          .set({
            tokenHash: token.tokenHash,
            tokenVersion,
            tokenKeyVersion: token.keyVersion,
            updatedAt: sql`current_timestamp`,
            updatedByUserId: input.userId,
          })
          .where(
            and(
              eq(invitations.id, invitation.id),
              eq(invitations.tokenVersion, invitation.tokenVersion)
            )
          );
        await enqueueOutboxJob(transaction, {
          type: 'identity.invitation.deliver',
          schemaVersion: 1,
          aggregateType: 'invitation',
          aggregateId: invitation.id,
          organizationId: input.organizationId,
          payload: { invitationId: invitation.id, tokenVersion },
          idempotencyKey: `invitation:${invitation.id}:delivery:${tokenVersion}`,
        });
        await appendAuditEvent(transaction, {
          ...auditActorFromAuthorization(input.userId, decision),
          selectedOrganizationId: input.organizationId,
          targetType: 'invitation',
          targetId: invitation.id,
          action: 'invitation.delivery_retried',
          requestId: input.requestId,
          beforeMetadata: { tokenVersion: invitation.tokenVersion },
          afterMetadata: { tokenVersion, batchId: input.batchId },
        });
      }

      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.organizationId,
        targetType: 'invitation_batch',
        targetId: input.batchId,
        action: 'invitation_batch.delivery_retried',
        requestId: input.requestId,
        afterMetadata: { retried: eligible.length },
      });
      const response = { batchId: input.batchId, retried: eligible.length };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'invitation_batch',
        resourceId: input.batchId,
      });
      return response;
    }
  );
}

function mapDeliveryStatus(
  status: (typeof outboxJobs.$inferSelect)['status'] | undefined
): InvitationDeliveryStatus {
  if (!status) return 'not_queued';
  return status === 'dead_letter' ? 'failed' : status;
}
