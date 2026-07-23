import { sql } from 'drizzle-orm';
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
import { externalConnections } from '@/modules/integrations-mcards/infrastructure/db/schema';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import { analyticsSchema, internalSchema } from '@/platform/db/schemas';

type SafeJson = Record<string, unknown>;

export const providerSyncScopes = internalSchema.table(
  'provider_sync_scopes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    operationKey: varchar('operation_key', { length: 240 }).notNull(),
    resourceNamespace: varchar('resource_namespace', {
      length: 80,
    }).notNull(),
    resourceExternalId: varchar('resource_external_id', {
      length: 180,
    }).notNull(),
    pollingMode: varchar('polling_mode', { length: 32 }).notNull(),
    status: varchar('status', { length: 24 }).notNull().default('active'),
    cursor: varchar('cursor', { length: 500 }),
    watermark: timestamp('watermark', { withTimezone: true }),
    lookbackSeconds: integer('lookback_seconds').notNull().default(3600),
    maxWindowSeconds: integer('max_window_seconds')
      .notNull()
      .default(2678400),
    maxPagesPerRun: integer('max_pages_per_run').notNull().default(10),
    lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true }),
    lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
    lastFailureAt: timestamp('last_failure_at', { withTimezone: true }),
    lastErrorCode: varchar('last_error_code', { length: 100 }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'provider_sync_scopes_mode_check',
      sql`${table.pollingMode} in ('updated_since', 'bounded_reconciliation')`
    ),
    check(
      'provider_sync_scopes_status_check',
      sql`${table.status} in ('active', 'paused', 'retired')`
    ),
    check(
      'provider_sync_scopes_bounds_check',
      sql`${table.lookbackSeconds} >= 0 and ${table.maxWindowSeconds} between 3600 and 2678400 and ${table.maxPagesPerRun} between 1 and 100`
    ),
    unique('provider_sync_scopes_identity_unique').on(
      table.distributorOrganizationId,
      table.connectionId,
      table.operationKey,
      table.resourceNamespace,
      table.resourceExternalId
    ),
    index('provider_sync_scopes_due_idx').on(
      table.status,
      table.lastSuccessAt,
      table.distributorOrganizationId
    ),
  ]
);

export const providerSyncRuns = internalSchema.table(
  'provider_sync_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    scopeId: uuid('scope_id')
      .notNull()
      .references(() => providerSyncScopes.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 24 }).notNull().default('running'),
    requestId: varchar('request_id', { length: 128 }).notNull(),
    cursorBefore: varchar('cursor_before', { length: 500 }),
    cursorAfter: varchar('cursor_after', { length: 500 }),
    watermarkBefore: timestamp('watermark_before', { withTimezone: true }),
    watermarkAfter: timestamp('watermark_after', { withTimezone: true }),
    windowFrom: timestamp('window_from', { withTimezone: true }).notNull(),
    windowTo: timestamp('window_to', { withTimezone: true }).notNull(),
    observedCount: integer('observed_count').notNull().default(0),
    insertedFactCount: integer('inserted_fact_count').notNull().default(0),
    projectionChangeCount: integer('projection_change_count')
      .notNull()
      .default(0),
    replayCount: integer('replay_count').notNull().default(0),
    malformedCount: integer('malformed_count').notNull().default(0),
    pageCount: integer('page_count').notNull().default(0),
    coverageComplete: boolean('coverage_complete').notNull().default(false),
    coverageStatement: text('coverage_statement').notNull(),
    errorCode: varchar('error_code', { length: 100 }),
    startedAt: timestamp('started_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'provider_sync_runs_status_check',
      sql`${table.status} in ('running', 'succeeded', 'failed', 'partial')`
    ),
    check(
      'provider_sync_runs_counts_check',
      sql`${table.observedCount} >= 0 and ${table.insertedFactCount} >= 0 and ${table.projectionChangeCount} >= 0 and ${table.replayCount} >= 0 and ${table.malformedCount} >= 0 and ${table.pageCount} >= 0`
    ),
    check(
      'provider_sync_runs_window_check',
      sql`${table.windowTo} >= ${table.windowFrom}`
    ),
    check(
      'provider_sync_runs_completion_check',
      sql`(${table.status} = 'running') = (${table.completedAt} is null)`
    ),
    index('provider_sync_runs_scope_started_idx').on(
      table.scopeId,
      table.startedAt
    ),
    index('provider_sync_runs_status_started_idx').on(
      table.status,
      table.startedAt
    ),
  ]
);

export const providerActivityFacts = analyticsSchema.table(
  'provider_activity_facts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    attributedPartnerOrganizationId: uuid(
      'attributed_partner_organization_id'
    ).references(() => organizations.id, { onDelete: 'restrict' }),
    governanceRelationshipId: uuid('governance_relationship_id'),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    operationKey: varchar('operation_key', { length: 240 }).notNull(),
    providerResourceNamespace: varchar('provider_resource_namespace', {
      length: 80,
    }).notNull(),
    providerResourceId: varchar('provider_resource_id', {
      length: 180,
    }).notNull(),
    providerEventId: varchar('provider_event_id', { length: 180 }).notNull(),
    versionKey: varchar('version_key', { length: 180 }).notNull(),
    deduplicationKey: varchar('deduplication_key', {
      length: 64,
    }).notNull(),
    factKind: varchar('fact_kind', { length: 24 }).notNull(),
    supersedesFactId: uuid('supersedes_fact_id'),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    providerUpdatedAt: timestamp('provider_updated_at', {
      withTimezone: true,
    }),
    observedAt: timestamp('observed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    status: varchar('status', { length: 80 }),
    amount: varchar('amount', { length: 80 }),
    currency: varchar('currency', { length: 16 }),
    safePayload: jsonb('safe_payload').$type<SafeJson>().notNull().default({}),
    syncRunId: uuid('sync_run_id').references(() => providerSyncRuns.id, {
      onDelete: 'restrict',
    }),
  },
  (table) => [
    check(
      'provider_activity_facts_kind_check',
      sql`${table.factKind} in ('original', 'correction', 'status_change', 'reversal', 'late')`
    ),
    check(
      'provider_activity_facts_dedup_check',
      sql`${table.deduplicationKey} ~ '^[0-9a-f]{64}$'`
    ),
    unique('provider_activity_facts_dedup_unique').on(
      table.deduplicationKey
    ),
    index('provider_activity_facts_tenant_time_idx').on(
      table.distributorOrganizationId,
      table.occurredAt,
      table.id
    ),
    index('provider_activity_facts_agency_time_idx').on(
      table.attributedPartnerOrganizationId,
      table.occurredAt,
      table.id
    ),
    index('provider_activity_facts_provider_event_idx').on(
      table.connectionId,
      table.operationKey,
      table.providerEventId,
      table.observedAt
    ),
  ]
);

export const currentActivityProjections = analyticsSchema.table(
  'current_activity_projections',
  {
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    operationKey: varchar('operation_key', { length: 240 }).notNull(),
    providerEventId: varchar('provider_event_id', { length: 180 }).notNull(),
    currentFactId: uuid('current_fact_id')
      .notNull()
      .references(() => providerActivityFacts.id, { onDelete: 'restrict' }),
    versionKey: varchar('version_key', { length: 180 }).notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    providerUpdatedAt: timestamp('provider_updated_at', {
      withTimezone: true,
    }),
    status: varchar('status', { length: 80 }),
    amount: varchar('amount', { length: 80 }),
    currency: varchar('currency', { length: 16 }),
    refreshedAt: timestamp('refreshed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'current_activity_projections_pk',
      columns: [
        table.distributorOrganizationId,
        table.connectionId,
        table.operationKey,
        table.providerEventId,
      ],
    }),
    index('current_activity_projections_tenant_time_idx').on(
      table.distributorOrganizationId,
      table.occurredAt,
      table.providerEventId
    ),
  ]
);

export const reconciliationFindings = internalSchema.table(
  'provider_reconciliation_findings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    syncRunId: uuid('sync_run_id')
      .notNull()
      .references(() => providerSyncRuns.id, { onDelete: 'restrict' }),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    kind: varchar('kind', { length: 24 }).notNull(),
    severity: varchar('severity', { length: 16 }).notNull(),
    status: varchar('status', { length: 24 }).notNull().default('open'),
    providerEventId: varchar('provider_event_id', { length: 180 }),
    localFactId: uuid('local_fact_id').references(
      () => providerActivityFacts.id,
      { onDelete: 'restrict' }
    ),
    fieldDifferences: jsonb('field_differences')
      .$type<SafeJson>()
      .notNull()
      .default({}),
    observedAt: timestamp('observed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'provider_reconciliation_findings_kind_check',
      sql`${table.kind} in ('missing', 'extra', 'divergent', 'malformed')`
    ),
    check(
      'provider_reconciliation_findings_severity_check',
      sql`${table.severity} in ('info', 'warning', 'error')`
    ),
    check(
      'provider_reconciliation_findings_status_check',
      sql`${table.status} in ('open', 'acknowledged', 'resolved')`
    ),
    index('provider_reconciliation_findings_tenant_idx').on(
      table.distributorOrganizationId,
      table.status,
      table.observedAt
    ),
  ]
);

export const metricContracts = analyticsSchema.table(
  'metric_contracts',
  {
    key: varchar('key', { length: 100 }).primaryKey(),
    version: integer('version').notNull(),
    title: varchar('title', { length: 160 }).notNull(),
    description: text('description').notNull(),
    aggregation: varchar('aggregation', { length: 24 }).notNull(),
    occurrenceField: varchar('occurrence_field', { length: 80 }).notNull(),
    currencyPolicy: varchar('currency_policy', { length: 80 }).notNull(),
    timeZonePolicy: varchar('time_zone_policy', { length: 80 }).notNull(),
    dimensionKeys: jsonb('dimension_keys').$type<string[]>().notNull(),
    lateEventPolicy: text('late_event_policy').notNull(),
    freshnessTargetSeconds: integer('freshness_target_seconds').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('metric_contracts_version_check', sql`${table.version} > 0`),
    check(
      'metric_contracts_aggregation_check',
      sql`${table.aggregation} in ('count', 'sum_amount')`
    ),
    check(
      'metric_contracts_freshness_check',
      sql`${table.freshnessTargetSeconds} > 0`
    ),
  ]
);

export const metricRefreshes = analyticsSchema.table(
  'metric_refreshes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    metricKey: varchar('metric_key', { length: 100 })
      .notNull()
      .references(() => metricContracts.key, { onDelete: 'restrict' }),
    status: varchar('status', { length: 24 }).notNull(),
    windowFrom: timestamp('window_from', { withTimezone: true }).notNull(),
    windowTo: timestamp('window_to', { withTimezone: true }).notNull(),
    sourceWatermark: timestamp('source_watermark', { withTimezone: true }),
    value: varchar('value', { length: 80 }).notNull(),
    currency: varchar('currency', { length: 16 }),
    dimensions: jsonb('dimensions').$type<SafeJson>().notNull().default({}),
    coverageStatement: text('coverage_statement').notNull(),
    refreshedAt: timestamp('refreshed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'metric_refreshes_status_check',
      sql`${table.status} in ('fresh', 'stale', 'partial', 'failed')`
    ),
    uniqueIndex('metric_refreshes_current_unique').on(
      table.distributorOrganizationId,
      table.metricKey,
      table.windowFrom,
      table.windowTo,
      table.currency
    ),
    index('metric_refreshes_tenant_idx').on(
      table.distributorOrganizationId,
      table.refreshedAt
    ),
  ]
);

export const operationalExports = internalSchema.table(
  'operational_exports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerOrganizationId: uuid('owner_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    audience: varchar('audience', { length: 24 }).notNull(),
    requestedByUserId: uuid('requested_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 24 })
      .notNull()
      .default('pending'),
    format: varchar('format', { length: 16 }).notNull().default('csv'),
    piiMode: varchar('pii_mode', { length: 16 })
      .notNull()
      .default('masked'),
    distributorOrganizationIds: jsonb('distributor_organization_ids')
      .$type<string[]>()
      .notNull(),
    windowFrom: timestamp('window_from', { withTimezone: true }).notNull(),
    windowTo: timestamp('window_to', { withTimezone: true }).notNull(),
    maxRows: integer('max_rows').notNull(),
    rowCount: integer('row_count'),
    truncated: boolean('truncated'),
    coverageStatement: text('coverage_statement').notNull(),
    artifact: text('artifact'),
    artifactSha256: varchar('artifact_sha256', { length: 64 }),
    requestedAt: timestamp('requested_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    failureCode: varchar('failure_code', { length: 100 }),
  },
  (table) => [
    check(
      'operational_exports_audience_check',
      sql`${table.audience} in ('distributor', 'partner')`
    ),
    check(
      'operational_exports_status_check',
      sql`${table.status} in ('pending', 'processing', 'ready', 'failed', 'expired')`
    ),
    check(
      'operational_exports_format_check',
      sql`${table.format} = 'csv'`
    ),
    check(
      'operational_exports_pii_check',
      sql`${table.piiMode} = 'masked'`
    ),
    check(
      'operational_exports_bounds_check',
      sql`${table.windowTo} >= ${table.windowFrom} and ${table.maxRows} between 1 and 10000`
    ),
    check(
      'operational_exports_completion_check',
      sql`${table.status} not in ('ready', 'failed') or ${table.completedAt} is not null`
    ),
    index('operational_exports_owner_idx').on(
      table.ownerOrganizationId,
      table.requestedAt
    ),
    index('operational_exports_expiry_idx').on(
      table.status,
      table.expiresAt
    ),
  ]
);
