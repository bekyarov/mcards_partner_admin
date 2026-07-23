import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  smallint,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { internalSchema } from '@/platform/db/schemas';
import type {
  JobAttemptOutcome,
  OutboxJobStatus,
} from '../../domain/job';

type SafeJobPayload = Record<string, unknown>;

export const outboxJobs = internalSchema.table(
  'outbox_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    type: varchar('type', { length: 160 }).notNull(),
    schemaVersion: smallint('schema_version').notNull(),
    aggregateType: varchar('aggregate_type', { length: 100 }).notNull(),
    aggregateId: varchar('aggregate_id', { length: 200 }).notNull(),
    organizationId: uuid('organization_id'),
    payload: jsonb('payload').$type<SafeJobPayload>().notNull().default({}),
    payloadHash: varchar('payload_hash', { length: 64 }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 240 })
      .notNull()
      .unique(),
    status: varchar('status', { length: 24 })
      .$type<OutboxJobStatus>()
      .notNull()
      .default('pending'),
    priority: smallint('priority').notNull().default(0),
    availableAt: timestamp('available_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    leaseOwner: varchar('lease_owner', { length: 160 }),
    leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
    attemptCount: integer('attempt_count').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(10),
    manualRetryCount: integer('manual_retry_count').notNull().default(0),
    lastManualRetryAt: timestamp('last_manual_retry_at', {
      withTimezone: true,
    }),
    lastErrorCode: varchar('last_error_code', { length: 100 }),
    lastErrorDetail: varchar('last_error_detail', { length: 500 }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'outbox_jobs_type_format_check',
      sql`${table.type} ~ '^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$'`
    ),
    check('outbox_jobs_schema_version_check', sql`${table.schemaVersion} > 0`),
    check(
      'outbox_jobs_payload_hash_check',
      sql`${table.payloadHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      'outbox_jobs_status_check',
      sql`${table.status} in ('pending', 'processing', 'succeeded', 'dead_letter', 'cancelled')`
    ),
    check(
      'outbox_jobs_attempts_check',
      sql`${table.attemptCount} >= 0 and ${table.maxAttempts} > 0 and ${table.attemptCount} <= ${table.maxAttempts}`
    ),
    check(
      'outbox_jobs_manual_retry_count_check',
      sql`${table.manualRetryCount} >= 0`
    ),
    check(
      'outbox_jobs_lease_check',
      sql`(${table.leaseOwner} is null) = (${table.leaseExpiresAt} is null)`
    ),
    check(
      'outbox_jobs_completion_check',
      sql`(${table.status} in ('succeeded', 'dead_letter', 'cancelled')) = (${table.completedAt} is not null)`
    ),
    index('outbox_jobs_claim_idx').on(
      table.status,
      table.priority,
      table.availableAt,
      table.createdAt
    ),
    index('outbox_jobs_lease_recovery_idx').on(
      table.status,
      table.leaseExpiresAt
    ),
    index('outbox_jobs_aggregate_idx').on(
      table.aggregateType,
      table.aggregateId
    ),
  ]
);

export const jobAttempts = internalSchema.table(
  'job_attempts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    jobId: uuid('job_id')
      .notNull()
      .references(() => outboxJobs.id, { onDelete: 'cascade' }),
    attemptNumber: integer('attempt_number').notNull(),
    workerId: varchar('worker_id', { length: 160 }).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    outcome: varchar('outcome', { length: 24 }).$type<JobAttemptOutcome>(),
    errorCode: varchar('error_code', { length: 100 }),
    errorDetail: varchar('error_detail', { length: 500 }),
  },
  (table) => [
    check('job_attempts_number_check', sql`${table.attemptNumber} > 0`),
    check(
      'job_attempts_outcome_check',
      sql`${table.outcome} is null or ${table.outcome} in ('succeeded', 'cancelled', 'retry_scheduled', 'dead_letter')`
    ),
    check(
      'job_attempts_completion_check',
      sql`(${table.completedAt} is null) = (${table.outcome} is null)`
    ),
    unique('job_attempts_job_number_unique').on(
      table.jobId,
      table.attemptNumber
    ),
    index('job_attempts_job_started_idx').on(table.jobId, table.startedAt),
  ]
);

export type OutboxJobRow = typeof outboxJobs.$inferSelect;
export type NewOutboxJobRow = typeof outboxJobs.$inferInsert;
