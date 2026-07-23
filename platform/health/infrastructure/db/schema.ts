import { sql } from 'drizzle-orm';
import {
  check,
  jsonb,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';
import { internalSchema } from '@/platform/db/schemas';

export type ServiceHeartbeatDetails = Readonly<Record<string, unknown>>;

export const serviceHeartbeats = internalSchema.table(
  'service_heartbeats',
  {
    serviceName: varchar('service_name', { length: 120 }).primaryKey(),
    instanceId: varchar('instance_id', { length: 160 }).notNull(),
    state: varchar('state', { length: 16 })
      .$type<'starting' | 'healthy' | 'degraded' | 'stopping'>()
      .notNull(),
    details: jsonb('details').$type<ServiceHeartbeatDetails>().notNull().default({}),
    startedAt: timestamp('started_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'service_heartbeats_name_format_check',
      sql`${table.serviceName} ~ '^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$'`
    ),
    check(
      'service_heartbeats_state_check',
      sql`${table.state} in ('starting', 'healthy', 'degraded', 'stopping')`
    ),
  ]
);

export type ServiceHeartbeatRow = typeof serviceHeartbeats.$inferSelect;
