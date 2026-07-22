import { sql } from 'drizzle-orm';
import {
  check,
  index,
  jsonb,
  smallint,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { internalSchema } from '@/platform/db/schemas';
import type { IdempotencyState } from '../../domain/idempotency';

type SafeResponseEnvelope = Record<string, unknown>;

export const idempotencyKeys = internalSchema.table(
  'idempotency_keys',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorUserId: uuid('actor_user_id'),
    organizationId: uuid('organization_id'),
    operation: varchar('operation', { length: 160 }).notNull(),
    key: varchar('key', { length: 200 }).notNull(),
    requestHash: varchar('request_hash', { length: 64 }).notNull(),
    state: varchar('state', { length: 20 })
      .$type<IdempotencyState>()
      .notNull()
      .default('in_progress'),
    responseStatus: smallint('response_status'),
    responseEnvelope: jsonb('response_envelope').$type<SafeResponseEnvelope>(),
    resourceType: varchar('resource_type', { length: 100 }),
    resourceId: varchar('resource_id', { length: 200 }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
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
      'idempotency_keys_operation_format_check',
      sql`${table.operation} ~ '^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$'`
    ),
    check(
      'idempotency_keys_request_hash_check',
      sql`${table.requestHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      'idempotency_keys_state_check',
      sql`${table.state} in ('in_progress', 'completed', 'failed')`
    ),
    check(
      'idempotency_keys_completion_check',
      sql`(${table.state} = 'in_progress') = (${table.completedAt} is null)`
    ),
    check(
      'idempotency_keys_response_status_check',
      sql`${table.responseStatus} is null or (${table.responseStatus} >= 100 and ${table.responseStatus} <= 599)`
    ),
    check(
      'idempotency_keys_resource_shape_check',
      sql`(${table.resourceType} is null) = (${table.resourceId} is null)`
    ),
    unique('idempotency_keys_scope_operation_key_unique')
      .on(
        table.actorUserId,
        table.organizationId,
        table.operation,
        table.key
      )
      .nullsNotDistinct(),
    index('idempotency_keys_expiry_idx').on(table.expiresAt),
  ]
);

export type IdempotencyKeyRow = typeof idempotencyKeys.$inferSelect;
