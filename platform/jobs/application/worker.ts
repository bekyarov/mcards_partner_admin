import { and, asc, eq, inArray, lt, lte, or, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { jobAttempts, outboxJobs } from '../infrastructure/db/schema';
import {
  OutboxLeaseLostError,
  outboxRetryDelaySeconds,
} from '../domain/job';

export type ClaimedOutboxJob = {
  id: string;
  type: string;
  schemaVersion: number;
  aggregateType: string;
  aggregateId: string;
  organizationId: string | null;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  attemptCount: number;
  maxAttempts: number;
  workerId: string;
};

export async function claimOutboxJobs(
  database: Database,
  input: {
    workerId: string;
    types: readonly string[];
    aggregateIds?: readonly string[];
    limit?: number;
    leaseSeconds?: number;
  }
): Promise<ClaimedOutboxJob[]> {
  const limit = Math.max(1, Math.min(input.limit ?? 20, 100));
  const leaseSeconds = Math.max(10, Math.min(input.leaseSeconds ?? 60, 600));
  if (input.types.length === 0 || input.aggregateIds?.length === 0) return [];

  return database.transaction(async (transaction) => {
    const exhaustedLeases = await transaction
      .select({
        id: outboxJobs.id,
        attemptCount: outboxJobs.attemptCount,
      })
      .from(outboxJobs)
      .where(
        and(
          eq(outboxJobs.status, 'processing'),
          lte(outboxJobs.leaseExpiresAt, sql`current_timestamp`),
          sql`${outboxJobs.attemptCount} >= ${outboxJobs.maxAttempts}`
        )
      )
      .limit(limit)
      .for('update', { skipLocked: true });

    if (exhaustedLeases.length > 0) {
      const completedAt = new Date();
      for (const job of exhaustedLeases) {
        await transaction
          .update(jobAttempts)
          .set({
            completedAt,
            outcome: 'dead_letter',
            errorCode: 'worker_lease_expired',
          })
          .where(
            and(
              eq(jobAttempts.jobId, job.id),
              eq(jobAttempts.attemptNumber, job.attemptCount)
            )
          );
      }
      await transaction
        .update(outboxJobs)
        .set({
          status: 'dead_letter',
          leaseOwner: null,
          leaseExpiresAt: null,
          completedAt,
          updatedAt: completedAt,
          lastErrorCode: 'worker_lease_expired',
        })
        .where(inArray(outboxJobs.id, exhaustedLeases.map(({ id }) => id)));
    }

    const candidates = await transaction
      .select({
        id: outboxJobs.id,
        status: outboxJobs.status,
        attemptCount: outboxJobs.attemptCount,
      })
      .from(outboxJobs)
      .where(
        and(
          inArray(outboxJobs.type, [...input.types]),
          input.aggregateIds
            ? inArray(outboxJobs.aggregateId, [...input.aggregateIds])
            : undefined,
          lt(outboxJobs.attemptCount, outboxJobs.maxAttempts),
          or(
            and(
              eq(outboxJobs.status, 'pending'),
              lte(outboxJobs.availableAt, sql`current_timestamp`)
            ),
            and(
              eq(outboxJobs.status, 'processing'),
              lte(outboxJobs.leaseExpiresAt, sql`current_timestamp`)
            )
          )
        )
      )
      .orderBy(asc(outboxJobs.priority), asc(outboxJobs.createdAt))
      .limit(limit)
      .for('update', { skipLocked: true });
    if (candidates.length === 0) return [];

    const reclaimed = candidates.filter(({ status }) => status === 'processing');
    if (reclaimed.length > 0) {
      const completedAt = new Date();
      for (const job of reclaimed) {
        await transaction
          .update(jobAttempts)
          .set({
            completedAt,
            outcome: 'retry_scheduled',
            errorCode: 'worker_lease_expired',
          })
          .where(
            and(
              eq(jobAttempts.jobId, job.id),
              eq(jobAttempts.attemptNumber, job.attemptCount)
            )
          );
      }
    }

    const ids = candidates.map(({ id }) => id);
    const claimed = await transaction
      .update(outboxJobs)
      .set({
        status: 'processing',
        leaseOwner: input.workerId,
        leaseExpiresAt: sql`current_timestamp + (${leaseSeconds} * interval '1 second')`,
        attemptCount: sql`${outboxJobs.attemptCount} + 1`,
        updatedAt: sql`current_timestamp`,
      })
      .where(inArray(outboxJobs.id, ids))
      .returning({
        id: outboxJobs.id,
        type: outboxJobs.type,
        schemaVersion: outboxJobs.schemaVersion,
        aggregateType: outboxJobs.aggregateType,
        aggregateId: outboxJobs.aggregateId,
        organizationId: outboxJobs.organizationId,
        payload: outboxJobs.payload,
        idempotencyKey: outboxJobs.idempotencyKey,
        attemptCount: outboxJobs.attemptCount,
        maxAttempts: outboxJobs.maxAttempts,
      });

    await transaction.insert(jobAttempts).values(
      claimed.map((job) => ({
        jobId: job.id,
        attemptNumber: job.attemptCount,
        workerId: input.workerId,
      }))
    );
    return claimed.map((job) => ({ ...job, workerId: input.workerId }));
  });
}

export async function completeOutboxJob(
  database: Database,
  job: ClaimedOutboxJob,
  result:
    | { outcome: 'succeeded' }
    | { outcome: 'cancelled' }
    | {
        outcome: 'failed';
        errorCode: string;
        errorDetail?: string;
        retryable?: boolean;
      }
) {
  return database.transaction(async (transaction) => {
    const completedAt = new Date();
    if (result.outcome !== 'failed') {
      const completed = await transaction
        .update(outboxJobs)
        .set({
          status: result.outcome,
          leaseOwner: null,
          leaseExpiresAt: null,
          completedAt,
          updatedAt: completedAt,
          lastErrorCode: null,
          lastErrorDetail: null,
        })
        .where(
          and(
            eq(outboxJobs.id, job.id),
            eq(outboxJobs.status, 'processing'),
            eq(outboxJobs.leaseOwner, job.workerId)
          )
        )
        .returning({ id: outboxJobs.id });
      if (!completed[0]) throw new OutboxLeaseLostError(job.id);
      await transaction
        .update(jobAttempts)
        .set({ completedAt, outcome: result.outcome })
        .where(
          and(
            eq(jobAttempts.jobId, job.id),
            eq(jobAttempts.attemptNumber, job.attemptCount)
          )
        );
      return;
    }

    const deadLetter =
      result.retryable === false || job.attemptCount >= job.maxAttempts;
    const retryDelaySeconds = outboxRetryDelaySeconds(job.attemptCount);
    const completed = await transaction
      .update(outboxJobs)
      .set({
        status: deadLetter ? 'dead_letter' : 'pending',
        availableAt: deadLetter
          ? sql`current_timestamp`
          : sql`current_timestamp + (${retryDelaySeconds} * interval '1 second')`,
        leaseOwner: null,
        leaseExpiresAt: null,
        completedAt: deadLetter ? completedAt : null,
        updatedAt: completedAt,
        lastErrorCode: result.errorCode.slice(0, 100),
        lastErrorDetail: result.errorDetail?.slice(0, 500) ?? null,
      })
      .where(
        and(
          eq(outboxJobs.id, job.id),
          eq(outboxJobs.status, 'processing'),
          eq(outboxJobs.leaseOwner, job.workerId)
        )
      )
      .returning({ id: outboxJobs.id });
    if (!completed[0]) throw new OutboxLeaseLostError(job.id);
    await transaction
      .update(jobAttempts)
      .set({
        completedAt,
        outcome: deadLetter ? 'dead_letter' : 'retry_scheduled',
        errorCode: result.errorCode.slice(0, 100),
        errorDetail: result.errorDetail?.slice(0, 500) ?? null,
      })
      .where(
        and(
          eq(jobAttempts.jobId, job.id),
          eq(jobAttempts.attemptNumber, job.attemptCount)
        )
      );
  });
}
