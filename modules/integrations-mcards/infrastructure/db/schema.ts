import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from '@/lib/db/schema/auth';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import { auditColumns } from '@/platform/db/columns';
import { appSchema, internalSchema } from '@/platform/db/schemas';
import type {
  ConnectionHealthStatus,
  DistributorLaunchState,
  ExternalConnectionStatus,
  MCardsEnvironment,
  MCardsMappingSetStatus,
  MCardsResourceType,
  ReadinessCheckStatus,
  ReadinessStatus,
  ValidationRunStatus,
} from '../../domain/integration';

type SafeJson = Record<string, unknown>;

export const externalConnections = internalSchema.table(
  'external_connections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    provider: varchar('provider', { length: 40 }).notNull().default('mcards'),
    environment: varchar('environment', { length: 24 })
      .$type<MCardsEnvironment>()
      .notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    status: varchar('status', { length: 24 })
      .$type<ExternalConnectionStatus>()
      .notNull()
      .default('draft'),
    apiBaseUrl: text('api_base_url').notNull(),
    credentialReference: varchar('credential_reference', { length: 160 }).notNull(),
    capabilities: jsonb('capabilities').$type<string[]>().notNull().default([]),
    healthStatus: varchar('health_status', { length: 24 })
      .$type<ConnectionHealthStatus>()
      .notNull()
      .default('unknown'),
    lastHealthCheckedAt: timestamp('last_health_checked_at', {
      withTimezone: true,
    }),
    lastHealthErrorCode: varchar('last_health_error_code', { length: 100 }),
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    ...auditColumns(),
  },
  (table) => [
    check('external_connections_provider_check', sql`${table.provider} = 'mcards'`),
    check(
      'external_connections_environment_check',
      sql`${table.environment} in ('uat', 'production')`
    ),
    check(
      'external_connections_status_check',
      sql`${table.status} in ('draft', 'active', 'disabled', 'retired')`
    ),
    check(
      'external_connections_health_check',
      sql`${table.healthStatus} in ('unknown', 'healthy', 'degraded', 'unavailable')`
    ),
    check(
      'external_connections_https_check',
      sql`${table.apiBaseUrl} ~ '^https://[^/?#]+(:[0-9]+)?(/[^?#]*)?$'`
    ),
    check(
      'external_connections_credential_reference_check',
      sql`${table.credentialReference} ~ '^env:MCARDS_[A-Z0-9_]+$'`
    ),
    check(
      'external_connections_retired_state_check',
      sql`(${table.status} = 'retired') = (${table.retiredAt} is not null)`
    ),
    unique('external_connections_identity_unique').on(
      table.provider,
      table.environment,
      table.name
    ),
    uniqueIndex('external_connections_active_environment_unique')
      .on(table.provider, table.environment)
      .where(sql`${table.status} = 'active'`),
    index('external_connections_status_idx').on(
      table.provider,
      table.environment,
      table.status
    ),
  ]
);

export const mCardsMappingSets = internalSchema.table(
  'mcards_mapping_sets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    version: integer('version').notNull(),
    status: varchar('status', { length: 24 })
      .$type<MCardsMappingSetStatus>()
      .notNull()
      .default('draft'),
    associationConfirmed: boolean('association_confirmed').notNull().default(false),
    confirmedByUserId: uuid('confirmed_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    lastValidatedAt: timestamp('last_validated_at', { withTimezone: true }),
    validationSummary: jsonb('validation_summary').$type<SafeJson>(),
    activatedByUserId: uuid('activated_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    activatedAt: timestamp('activated_at', { withTimezone: true }),
    retiredByUserId: uuid('retired_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    ...auditColumns(),
  },
  (table) => [
    check('mcards_mapping_sets_version_check', sql`${table.version} > 0`),
    check(
      'mcards_mapping_sets_status_check',
      sql`${table.status} in ('draft', 'validating', 'valid', 'invalid', 'active', 'degraded', 'retired')`
    ),
    check(
      'mcards_mapping_sets_confirmation_check',
      sql`${table.associationConfirmed} = (${table.confirmedByUserId} is not null and ${table.confirmedAt} is not null)`
    ),
    check(
      'mcards_mapping_sets_activation_check',
      sql`${table.status} not in ('active', 'degraded') or (${table.activatedByUserId} is not null and ${table.activatedAt} is not null)`
    ),
    check(
      'mcards_mapping_sets_retired_check',
      sql`(${table.status} = 'retired') = (${table.retiredByUserId} is not null and ${table.retiredAt} is not null)`
    ),
    unique('mcards_mapping_sets_version_unique').on(
      table.distributorOrganizationId,
      table.connectionId,
      table.version
    ),
    uniqueIndex('mcards_mapping_sets_operational_unique')
      .on(table.distributorOrganizationId, table.connectionId)
      .where(sql`${table.status} in ('active', 'degraded')`),
    index('mcards_mapping_sets_distributor_status_idx').on(
      table.distributorOrganizationId,
      table.status,
      table.version
    ),
  ]
);

export const externalMappings = internalSchema.table(
  'external_mappings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    mappingSetId: uuid('mapping_set_id')
      .notNull()
      .references(() => mCardsMappingSets.id, { onDelete: 'restrict' }),
    resourceType: varchar('resource_type', { length: 40 })
      .$type<MCardsResourceType>()
      .notNull(),
    externalId: uuid('external_id').notNull(),
    isPrimary: boolean('is_primary').notNull().default(false),
    label: varchar('label', { length: 160 }),
    ...auditColumns(),
  },
  (table) => [
    check(
      'external_mappings_resource_type_check',
      sql`${table.resourceType} in ('distributor', 'distributor_card', 'currency')`
    ),
    check(
      'external_mappings_primary_type_check',
      sql`not ${table.isPrimary} or ${table.resourceType} = 'distributor_card'`
    ),
    unique('external_mappings_set_resource_unique').on(
      table.mappingSetId,
      table.resourceType,
      table.externalId
    ),
    uniqueIndex('external_mappings_one_distributor_per_set')
      .on(table.mappingSetId)
      .where(sql`${table.resourceType} = 'distributor'`),
    uniqueIndex('external_mappings_one_primary_card_per_set')
      .on(table.mappingSetId)
      .where(sql`${table.resourceType} = 'distributor_card' and ${table.isPrimary}`),
    index('external_mappings_external_lookup_idx').on(
      table.resourceType,
      table.externalId
    ),
  ]
);

export const mappingValidationRuns = internalSchema.table(
  'mapping_validation_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    mappingSetId: uuid('mapping_set_id')
      .notNull()
      .references(() => mCardsMappingSets.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 24 })
      .$type<ValidationRunStatus>()
      .notNull()
      .default('pending'),
    requestedByUserId: uuid('requested_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    requestId: uuid('request_id').notNull(),
    safeEvidence: jsonb('safe_evidence').$type<SafeJson>().notNull().default({}),
    errorCode: varchar('error_code', { length: 100 }),
    errorDetail: text('error_detail'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'mapping_validation_runs_status_check',
      sql`${table.status} in ('pending', 'running', 'succeeded', 'failed')`
    ),
    check(
      'mapping_validation_runs_lifecycle_check',
      sql`(${table.status} = 'pending' and ${table.startedAt} is null and ${table.completedAt} is null)
        or (${table.status} = 'running' and ${table.startedAt} is not null and ${table.completedAt} is null)
        or (${table.status} in ('succeeded', 'failed') and ${table.startedAt} is not null and ${table.completedAt} is not null)`
    ),
    index('mapping_validation_runs_set_created_idx').on(
      table.mappingSetId,
      table.createdAt
    ),
  ]
);

export const distributorLaunches = appSchema.table(
  'distributor_launches',
  {
    distributorOrganizationId: uuid('distributor_organization_id')
      .primaryKey()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    state: varchar('state', { length: 32 })
      .$type<DistributorLaunchState>()
      .notNull()
      .default('mapping_required'),
    activeMappingSetId: uuid('active_mapping_set_id').references(
      () => mCardsMappingSets.id,
      { onDelete: 'restrict' }
    ),
    readinessStatus: varchar('readiness_status', { length: 24 })
      .$type<ReadinessStatus>()
      .notNull()
      .default('unknown'),
    readinessVersion: integer('readiness_version').notNull().default(0),
    readinessRunId: uuid('readiness_run_id'),
    readinessCheckedAt: timestamp('readiness_checked_at', { withTimezone: true }),
    readinessCheckedByUserId: uuid('readiness_checked_by_user_id').references(
      () => users.id,
      { onDelete: 'restrict' }
    ),
    liveAt: timestamp('live_at', { withTimezone: true }),
    liveByUserId: uuid('live_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    suspendedAt: timestamp('suspended_at', { withTimezone: true }),
    suspendedByUserId: uuid('suspended_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    archivedByUserId: uuid('archived_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    ...auditColumns(),
  },
  (table) => [
    check(
      'distributor_launches_state_check',
      sql`${table.state} in ('draft', 'mapping_required', 'validating', 'ready', 'live', 'mapping_error', 'suspended', 'archived')`
    ),
    check(
      'distributor_launches_readiness_check',
      sql`${table.readinessStatus} in ('unknown', 'ready', 'blocked')`
    ),
    check(
      'distributor_launches_readiness_version_check',
      sql`${table.readinessVersion} >= 0`
    ),
    check(
      'distributor_launches_live_state_check',
      sql`${table.state} <> 'live' or (${table.activeMappingSetId} is not null and ${table.liveAt} is not null and ${table.liveByUserId} is not null and ${table.readinessStatus} = 'ready')`
    ),
    check(
      'distributor_launches_suspended_state_check',
      sql`${table.state} <> 'suspended' or (${table.suspendedAt} is not null and ${table.suspendedByUserId} is not null)`
    ),
    check(
      'distributor_launches_archived_state_check',
      sql`(${table.state} = 'archived') = (${table.archivedAt} is not null and ${table.archivedByUserId} is not null)`
    ),
    index('distributor_launches_state_idx').on(table.state, table.readinessStatus),
  ]
);

export const launchReadinessChecks = appSchema.table(
  'launch_readiness_checks',
  {
    runId: uuid('run_id').notNull(),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => distributorLaunches.distributorOrganizationId, {
        onDelete: 'restrict',
      }),
    checkKey: varchar('check_key', { length: 100 }).notNull(),
    status: varchar('status', { length: 16 })
      .$type<ReadinessCheckStatus>()
      .notNull(),
    blocking: boolean('blocking').notNull().default(true),
    safeDetails: jsonb('safe_details').$type<SafeJson>().notNull().default({}),
    checkedAt: timestamp('checked_at', { withTimezone: true }).notNull().defaultNow(),
    checkedByUserId: uuid('checked_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    primaryKey({
      name: 'launch_readiness_checks_pk',
      columns: [table.runId, table.checkKey],
    }),
    check(
      'launch_readiness_checks_key_check',
      sql`${table.checkKey} ~ '^[a-z][a-z0-9_]*$'`
    ),
    check(
      'launch_readiness_checks_status_check',
      sql`${table.status} in ('passed', 'failed')`
    ),
    index('launch_readiness_checks_distributor_run_idx').on(
      table.distributorOrganizationId,
      table.runId
    ),
  ]
);

export const distributorLaunchEvents = appSchema.table(
  'distributor_launch_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => distributorLaunches.distributorOrganizationId, {
        onDelete: 'restrict',
      }),
    fromState: varchar('from_state', { length: 32 }).$type<DistributorLaunchState>(),
    toState: varchar('to_state', { length: 32 })
      .$type<DistributorLaunchState>()
      .notNull(),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    requestId: uuid('request_id').notNull(),
    reason: text('reason'),
    metadata: jsonb('metadata').$type<SafeJson>().notNull().default({}),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'distributor_launch_events_from_state_check',
      sql`${table.fromState} is null or ${table.fromState} in ('draft', 'mapping_required', 'validating', 'ready', 'live', 'mapping_error', 'suspended', 'archived')`
    ),
    check(
      'distributor_launch_events_to_state_check',
      sql`${table.toState} in ('draft', 'mapping_required', 'validating', 'ready', 'live', 'mapping_error', 'suspended', 'archived')`
    ),
    index('distributor_launch_events_distributor_time_idx').on(
      table.distributorOrganizationId,
      table.occurredAt
    ),
  ]
);

export const externalConnectionsRelations = relations(
  externalConnections,
  ({ many }) => ({ mappingSets: many(mCardsMappingSets) })
);

export const mCardsMappingSetsRelations = relations(
  mCardsMappingSets,
  ({ one, many }) => ({
    distributor: one(organizations, {
      fields: [mCardsMappingSets.distributorOrganizationId],
      references: [organizations.id],
    }),
    connection: one(externalConnections, {
      fields: [mCardsMappingSets.connectionId],
      references: [externalConnections.id],
    }),
    mappings: many(externalMappings),
    validationRuns: many(mappingValidationRuns),
  })
);

export const externalMappingsRelations = relations(externalMappings, ({ one }) => ({
  mappingSet: one(mCardsMappingSets, {
    fields: [externalMappings.mappingSetId],
    references: [mCardsMappingSets.id],
  }),
}));

export const mappingValidationRunsRelations = relations(
  mappingValidationRuns,
  ({ one }) => ({
    mappingSet: one(mCardsMappingSets, {
      fields: [mappingValidationRuns.mappingSetId],
      references: [mCardsMappingSets.id],
    }),
  })
);

export const distributorLaunchesRelations = relations(
  distributorLaunches,
  ({ one, many }) => ({
    distributor: one(organizations, {
      fields: [distributorLaunches.distributorOrganizationId],
      references: [organizations.id],
    }),
    activeMappingSet: one(mCardsMappingSets, {
      fields: [distributorLaunches.activeMappingSetId],
      references: [mCardsMappingSets.id],
    }),
    readinessChecks: many(launchReadinessChecks),
    events: many(distributorLaunchEvents),
  })
);
