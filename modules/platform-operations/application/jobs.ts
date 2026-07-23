import { and, desc, eq, inArray, lte, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { appendAuditEvent } from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import { jobAttempts, outboxJobs } from '@/platform/jobs/infrastructure/db/schema';

export class JobOperationInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'JobOperationInvariantError';
  }
}

export async function loadPlatformJobDiagnostics(
  database: Database,
  input: { userId: string; requestId: string; limit?: number }
) {
  const limit = Math.max(1, Math.min(input.limit ?? 100, 250));
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.jobs.manage',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const jobs = await transaction
        .select({
          id: outboxJobs.id,
          type: outboxJobs.type,
          aggregateType: outboxJobs.aggregateType,
          aggregateId: outboxJobs.aggregateId,
          organizationId: outboxJobs.organizationId,
          status: outboxJobs.status,
          attemptCount: outboxJobs.attemptCount,
          maxAttempts: outboxJobs.maxAttempts,
          manualRetryCount: outboxJobs.manualRetryCount,
          availableAt: outboxJobs.availableAt,
          leaseExpiresAt: outboxJobs.leaseExpiresAt,
          lastErrorCode: outboxJobs.lastErrorCode,
          lastErrorDetail: outboxJobs.lastErrorDetail,
          createdAt: outboxJobs.createdAt,
          updatedAt: outboxJobs.updatedAt,
          completedAt: outboxJobs.completedAt,
        })
        .from(outboxJobs)
        .orderBy(desc(outboxJobs.updatedAt))
        .limit(limit);
      const ids = jobs.map(({ id }) => id);
      const attempts = ids.length
        ? await transaction
            .select({
              id: jobAttempts.id,
              jobId: jobAttempts.jobId,
              attemptNumber: jobAttempts.attemptNumber,
              workerId: jobAttempts.workerId,
              startedAt: jobAttempts.startedAt,
              completedAt: jobAttempts.completedAt,
              outcome: jobAttempts.outcome,
              errorCode: jobAttempts.errorCode,
              errorDetail: jobAttempts.errorDetail,
            })
            .from(jobAttempts)
            .where(inArray(jobAttempts.jobId, ids))
            .orderBy(desc(jobAttempts.startedAt))
        : [];
      return jobs.map((job) => ({
        ...job,
        attempts: attempts.filter(({ jobId }) => jobId === job.id),
      }));
    }
  );
}

export async function manuallyRetryPlatformJob(
  database: Database,
  input: {
    userId: string;
    jobId: string;
    additionalAttempts?: number;
    reason: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const additionalAttempts = Math.max(
    1,
    Math.min(input.additionalAttempts ?? 3, 10)
  );
  const reason = input.reason.trim();
  if (reason.length < 8 || reason.length > 1_000) {
    throw new JobOperationInvariantError(
      'Manual retry reason must be between 8 and 1000 characters'
    );
  }
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.jobs.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        operation: 'platform.job.manual_retry',
        key: input.idempotencyKey,
        request: {
          jobId: input.jobId,
          additionalAttempts,
          reason,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new JobOperationInvariantError('Manual retry is incomplete');
        }
        return claim.responseEnvelope as {
          jobId: string;
          status: 'pending';
          maxAttempts: number;
        };
      }
      const rows = await transaction
        .select({
          status: outboxJobs.status,
          attemptCount: outboxJobs.attemptCount,
          maxAttempts: outboxJobs.maxAttempts,
        })
        .from(outboxJobs)
        .where(eq(outboxJobs.id, input.jobId))
        .limit(1)
        .for('update');
      const job = rows[0];
      if (!job || job.status !== 'dead_letter') {
        throw new JobOperationInvariantError(
          'Only a dead-letter job can be manually retried'
        );
      }
      const now = new Date();
      const maxAttempts = Math.max(
        job.maxAttempts,
        job.attemptCount + additionalAttempts
      );
      await transaction
        .update(outboxJobs)
        .set({
          status: 'pending',
          maxAttempts,
          manualRetryCount: sql`${outboxJobs.manualRetryCount} + 1`,
          lastManualRetryAt: now,
          availableAt: now,
          leaseOwner: null,
          leaseExpiresAt: null,
          completedAt: null,
          lastErrorCode: null,
          lastErrorDetail: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(outboxJobs.id, input.jobId),
            eq(outboxJobs.status, 'dead_letter')
          )
        );
      const response = {
        jobId: input.jobId,
        status: 'pending' as const,
        maxAttempts,
      };
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        accessPath: decision.path,
        targetType: 'outbox_job',
        targetId: input.jobId,
        action: 'platform.job.manually_retried',
        requestId: input.requestId,
        beforeMetadata: {
          status: job.status,
          attemptCount: job.attemptCount,
          maxAttempts: job.maxAttempts,
        },
        afterMetadata: {
          status: 'pending',
          maxAttempts,
          reason,
        },
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'outbox_job',
        resourceId: input.jobId,
      });
      return response;
    }
  );
}

export async function recoverPlatformStuckJobs(
  database: Database,
  input: {
    userId: string;
    reason: string;
    limit?: number;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const limit = Math.max(1, Math.min(input.limit ?? 100, 250));
  const reason = input.reason.trim();
  if (reason.length < 8 || reason.length > 1_000) {
    throw new JobOperationInvariantError(
      'Recovery reason must be between 8 and 1000 characters'
    );
  }
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.jobs.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        operation: 'platform.jobs.stuck_recovery',
        key: input.idempotencyKey,
        request: { reason, limit },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new JobOperationInvariantError('Stuck-job recovery is incomplete');
        }
        return claim.responseEnvelope as {
          recovered: number;
          retried: number;
          deadLettered: number;
        };
      }
      const rows = await transaction
        .select({
          id: outboxJobs.id,
          attemptCount: outboxJobs.attemptCount,
          maxAttempts: outboxJobs.maxAttempts,
        })
        .from(outboxJobs)
        .where(
          and(
            eq(outboxJobs.status, 'processing'),
            lte(outboxJobs.leaseExpiresAt, sql`current_timestamp`)
          )
        )
        .limit(limit)
        .for('update', { skipLocked: true });
      const now = new Date();
      let retried = 0;
      let deadLettered = 0;
      for (const job of rows) {
        const exhausted = job.attemptCount >= job.maxAttempts;
        await transaction
          .update(jobAttempts)
          .set({
            completedAt: now,
            outcome: exhausted ? 'dead_letter' : 'retry_scheduled',
            errorCode: 'worker_lease_expired',
          })
          .where(
            and(
              eq(jobAttempts.jobId, job.id),
              eq(jobAttempts.attemptNumber, job.attemptCount),
              sql`${jobAttempts.completedAt} is null`
            )
          );
        await transaction
          .update(outboxJobs)
          .set({
            status: exhausted ? 'dead_letter' : 'pending',
            availableAt: now,
            leaseOwner: null,
            leaseExpiresAt: null,
            completedAt: exhausted ? now : null,
            lastErrorCode: 'worker_lease_expired',
            updatedAt: now,
          })
          .where(eq(outboxJobs.id, job.id));
        if (exhausted) deadLettered += 1;
        else retried += 1;
      }
      const response = {
        recovered: rows.length,
        retried,
        deadLettered,
      };
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        accessPath: decision.path,
        targetType: 'outbox_job_queue',
        targetId: 'stuck',
        action: 'platform.jobs.stuck_recovered',
        requestId: input.requestId,
        afterMetadata: { ...response, reason },
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'outbox_job_queue',
        resourceId: 'stuck',
      });
      return response;
    }
  );
}
