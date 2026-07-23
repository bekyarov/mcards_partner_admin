import { sql } from 'drizzle-orm';
import {
  check,
  index,
  jsonb,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { internalSchema } from '@/platform/db/schemas';
import type {
  AuditAccessPath,
  AuditActorType,
  AuditMetadata,
} from '../../domain/audit';

export const auditEvents = internalSchema.table(
  'audit_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorType: varchar('actor_type', { length: 16 })
      .$type<AuditActorType>()
      .notNull(),
    actorUserId: uuid('actor_user_id'),
    selectedOrganizationId: uuid('selected_organization_id'),
    accessPath: varchar('access_path', { length: 16 })
      .$type<AuditAccessPath>()
      .notNull(),
    inheritedPartnerOrganizationId: uuid(
      'inherited_partner_organization_id'
    ),
    targetType: varchar('target_type', { length: 100 }).notNull(),
    targetId: varchar('target_id', { length: 200 }).notNull(),
    action: varchar('action', { length: 160 }).notNull(),
    requestId: varchar('request_id', { length: 128 }).notNull(),
    beforeMetadata: jsonb('before_metadata').$type<AuditMetadata>(),
    afterMetadata: jsonb('after_metadata').$type<AuditMetadata>(),
    metadata: jsonb('metadata').$type<AuditMetadata>().notNull().default({}),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'audit_events_actor_type_check',
      sql`${table.actorType} in ('user', 'system', 'worker', 'support')`
    ),
    check(
      'audit_events_access_path_check',
      sql`${table.accessPath} in ('direct', 'inherited', 'platform', 'system')`
    ),
    check(
      'audit_events_actor_user_check',
      sql`(${table.actorType} in ('user', 'support')) = (${table.actorUserId} is not null)`
    ),
    check(
      'audit_events_inherited_partner_check',
      sql`(${table.accessPath} = 'inherited') = (${table.inheritedPartnerOrganizationId} is not null)`
    ),
    check(
      'audit_events_action_format_check',
      sql`${table.action} ~ '^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$'`
    ),
    index('audit_events_organization_occurred_idx').on(
      table.selectedOrganizationId,
      table.occurredAt
    ),
    index('audit_events_actor_occurred_idx').on(
      table.actorUserId,
      table.occurredAt
    ),
    index('audit_events_target_occurred_idx').on(
      table.targetType,
      table.targetId,
      table.occurredAt
    ),
    index('audit_events_request_idx').on(table.requestId),
  ]
);

export type AuditEventRow = typeof auditEvents.$inferSelect;
export type NewAuditEventRow = typeof auditEvents.$inferInsert;
