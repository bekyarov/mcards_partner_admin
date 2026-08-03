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
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { users } from '@/lib/db/schema/auth';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import {
  configurationVersions,
  featureCatalog,
} from '@/modules/program-config/infrastructure/db/schema';
import { auditColumns } from '@/platform/db/columns';
import { appSchema, internalSchema } from '@/platform/db/schemas';
import type {
  ConnectionHealthStatus,
  DistributorLaunchState,
  ExternalConnectionStatus,
  MCardsEnvironment,
  MCardsMappingSetStatus,
  MCardsResourceType,
  ManualProviderResourceType,
  MappingValidationErrorCategory,
  ProviderWorkItemStatus,
  ProviderResourceNamespace,
  ReadinessCheckStatus,
  ReadinessStatus,
  ValidationRunStatus,
} from '../../domain/integration';
import type {
  ProviderFeatureReconciliationCardStatus,
  ProviderFeatureReconciliationStatus,
} from '../../domain/provider-command';
import type {
  ConfigurationAssetPurpose,
  ConfigurationAssetScanStatus,
  ConfigurationAssetStatus,
  ProviderCommandKind,
  ProviderCommandReconciliationStatus,
  ProviderCommandScopeType,
  ProviderCommandStatus,
  ProviderFeatureAssetPurpose,
} from '../../domain/provider-command';
import type { ProviderFeatureControlDocument } from '../../domain/provider-feature-control';
import type {
  GatedProviderIntentDocument,
  GatedProviderIntentKind,
  GatedProviderIntentStatus,
} from '../../domain/gated-provider-intent';
import type {
  ProviderWebhookAction,
  ProviderWebhookDesiredState,
  ProviderWebhookStatus,
} from '../../domain/provider-webhook-control';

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
    credentialVersion: integer('credential_version').notNull().default(1),
    credentialRotatedAt: timestamp('credential_rotated_at', {
      withTimezone: true,
    }),
    credentialRotatedByUserId: uuid('credential_rotated_by_user_id').references(
      () => users.id,
      { onDelete: 'restrict' }
    ),
    capabilities: jsonb('capabilities').$type<string[]>().notNull().default([]),
    healthStatus: varchar('health_status', { length: 24 })
      .$type<ConnectionHealthStatus>()
      .notNull()
      .default('unknown'),
    lastHealthCheckedAt: timestamp('last_health_checked_at', {
      withTimezone: true,
    }),
    lastHealthSuccessAt: timestamp('last_health_success_at', {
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
      'external_connections_credential_version_check',
      sql`${table.credentialVersion} > 0`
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
    lastValidationAttemptAt: timestamp('last_validation_attempt_at', {
      withTimezone: true,
    }),
    lastValidationSuccessAt: timestamp('last_validation_success_at', {
      withTimezone: true,
    }),
    validationErrorCategory: varchar('validation_error_category', {
      length: 40,
    }).$type<MappingValidationErrorCategory>(),
    operatorGuidance: text('operator_guidance'),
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
    check(
      'mcards_mapping_sets_validation_error_category_check',
      sql`${table.validationErrorCategory} is null or ${table.validationErrorCategory} in ('configuration', 'authentication', 'authorization', 'not_found', 'relationship_mismatch', 'provider_error', 'timeout', 'unavailable', 'malformed_response', 'unexpected')`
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
      sql`${table.resourceType} in ('distributor', 'marketer', 'distributor_card', 'currency', 'currency_provider', 'gateway')`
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

/**
 * Durable provider identifiers discovered below an explicitly mapped root.
 * The namespace is part of identity: Cards and Payment UUIDs are never
 * interchangeable even when their textual value happens to match.
 */
export const providerResourceLinks = internalSchema.table(
  'provider_resource_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    mappingSetId: uuid('mapping_set_id')
      .notNull()
      .references(() => mCardsMappingSets.id, { onDelete: 'restrict' }),
    namespace: varchar('namespace', { length: 64 })
      .$type<ProviderResourceNamespace>()
      .notNull(),
    externalId: varchar('external_id', { length: 180 }).notNull(),
    parentNamespace: varchar('parent_namespace', { length: 64 })
      .$type<ProviderResourceNamespace>(),
    parentExternalId: varchar('parent_external_id', { length: 180 }),
    firstObservedAt: timestamp('first_observed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastObservedAt: timestamp('last_observed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    ...auditColumns(),
  },
  (table) => [
    check(
      'provider_resource_links_namespace_check',
      sql`${table.namespace} in ('cards.distributor_card', 'cards.cardholder_card', 'cards.payment_account', 'cards.card_transaction', 'cards.payment_account_transaction', 'cards.linked_bank_transaction', 'payment.gateway', 'payment.account')`
    ),
    check(
      'provider_resource_links_parent_pair_check',
      sql`(${table.parentNamespace} is null) = (${table.parentExternalId} is null)`
    ),
    unique('provider_resource_links_identity_unique').on(
      table.connectionId,
      table.namespace,
      table.externalId
    ),
    index('provider_resource_links_tenant_namespace_idx').on(
      table.distributorOrganizationId,
      table.namespace,
      table.lastObservedAt
    ),
    index('provider_resource_links_parent_idx').on(
      table.connectionId,
      table.parentNamespace,
      table.parentExternalId
    ),
  ]
);

export const agencyMarketerMappings = internalSchema.table(
  'agency_marketer_mappings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    partnerOrganizationId: uuid('partner_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    version: integer('version').notNull(),
    marketerExternalId: uuid('marketer_external_id').notNull(),
    status: varchar('status', { length: 24 }).notNull().default('active'),
    associationConfirmed: boolean('association_confirmed').notNull(),
    confirmedByUserId: uuid('confirmed_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    reviewNote: text('review_note'),
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    retiredByUserId: uuid('retired_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    ...auditColumns(),
  },
  (table) => [
    check('agency_marketer_mappings_version_check', sql`${table.version} > 0`),
    check(
      'agency_marketer_mappings_status_check',
      sql`${table.status} in ('active', 'retired')`
    ),
    check(
      'agency_marketer_mappings_confirmation_check',
      sql`${table.associationConfirmed} = true`
    ),
    check(
      'agency_marketer_mappings_retired_check',
      sql`(${table.status} = 'retired') = (${table.retiredAt} is not null and ${table.retiredByUserId} is not null)`
    ),
    unique('agency_marketer_mappings_version_unique').on(
      table.partnerOrganizationId,
      table.connectionId,
      table.version
    ),
    uniqueIndex('agency_marketer_mappings_active_partner_unique')
      .on(table.partnerOrganizationId, table.connectionId)
      .where(sql`${table.status} = 'active'`),
    uniqueIndex('agency_marketer_mappings_active_provider_unique')
      .on(table.connectionId, table.marketerExternalId)
      .where(sql`${table.status} = 'active'`),
    index('agency_marketer_mappings_partner_status_idx').on(
      table.partnerOrganizationId,
      table.status,
      table.version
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
    requestId: varchar('request_id', { length: 128 }).notNull(),
    safeEvidence: jsonb('safe_evidence').$type<SafeJson>().notNull().default({}),
    errorCode: varchar('error_code', { length: 100 }),
    errorCategory: varchar('error_category', {
      length: 40,
    }).$type<MappingValidationErrorCategory>(),
    errorDetail: text('error_detail'),
    operatorGuidance: text('operator_guidance'),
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
    check(
      'mapping_validation_runs_error_category_check',
      sql`${table.errorCategory} is null or ${table.errorCategory} in ('configuration', 'authentication', 'authorization', 'not_found', 'relationship_mismatch', 'provider_error', 'timeout', 'unavailable', 'malformed_response', 'unexpected')`
    ),
    index('mapping_validation_runs_set_created_idx').on(
      table.mappingSetId,
      table.createdAt
    ),
  ]
);

export const providerWorkItems = internalSchema.table(
  'provider_work_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    resourceType: varchar('resource_type', { length: 40 })
      .$type<ManualProviderResourceType>()
      .notNull(),
    status: varchar('status', { length: 24 })
      .$type<ProviderWorkItemStatus>()
      .notNull()
      .default('requested'),
    requestedLabel: varchar('requested_label', { length: 160 }).notNull(),
    safeInstructions: text('safe_instructions'),
    providerExternalId: uuid('provider_external_id'),
    evidenceReference: varchar('evidence_reference', { length: 500 }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    completedByUserId: uuid('completed_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledByUserId: uuid('cancelled_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    ...auditColumns(),
  },
  (table) => [
    check(
      'provider_work_items_resource_type_check',
      sql`${table.resourceType} in ('distributor', 'distributor_card', 'currency')`
    ),
    check(
      'provider_work_items_status_check',
      sql`${table.status} in ('requested', 'in_progress', 'blocked', 'completed', 'cancelled')`
    ),
    check(
      'provider_work_items_completed_check',
      sql`(${table.status} = 'completed') = (${table.completedAt} is not null and ${table.completedByUserId} is not null and ${table.providerExternalId} is not null and ${table.evidenceReference} is not null)`
    ),
    check(
      'provider_work_items_cancelled_check',
      sql`(${table.status} = 'cancelled') = (${table.cancelledAt} is not null and ${table.cancelledByUserId} is not null)`
    ),
    index('provider_work_items_distributor_status_idx').on(
      table.distributorOrganizationId,
      table.status,
      table.createdAt
    ),
    index('provider_work_items_connection_status_idx').on(
      table.connectionId,
      table.status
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
    suspendedFromState: varchar('suspended_from_state', { length: 32 })
      .$type<Exclude<DistributorLaunchState, 'suspended'>>(),
    suspensionSource: varchar('suspension_source', { length: 24 }).$type<
      'agency' | 'provider'
    >(),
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
      sql`(${table.state} = 'suspended') = (${table.suspendedAt} is not null and ${table.suspendedByUserId} is not null and ${table.suspendedFromState} is not null and ${table.suspensionSource} is not null)`
    ),
    check(
      'distributor_launches_suspended_from_state_check',
      sql`${table.suspendedFromState} is null or ${table.suspendedFromState} in ('draft', 'mapping_required', 'validating', 'ready', 'live', 'mapping_error', 'archived')`
    ),
    check(
      'distributor_launches_suspension_source_check',
      sql`${table.suspensionSource} is null or ${table.suspensionSource} in ('agency', 'provider')`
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
    requestId: varchar('request_id', { length: 128 }).notNull(),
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

export const configurationAssets = appSchema.table(
  'configuration_assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    purpose: varchar('purpose', { length: 32 })
      .$type<ConfigurationAssetPurpose>()
      .notNull(),
    objectKey: varchar('object_key', { length: 320 }).notNull(),
    originalFileName: varchar('original_file_name', { length: 240 }).notNull(),
    contentType: varchar('content_type', { length: 80 }).notNull(),
    byteSize: integer('byte_size').notNull(),
    width: integer('width'),
    height: integer('height'),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    scanStatus: varchar('scan_status', { length: 24 })
      .$type<ConfigurationAssetScanStatus>()
      .notNull()
      .default('pending'),
    scanEvidenceReference: varchar('scan_evidence_reference', { length: 240 }),
    scannedAt: timestamp('scanned_at', { withTimezone: true }),
    status: varchar('status', { length: 24 })
      .$type<ConfigurationAssetStatus>()
      .notNull()
      .default('staged'),
    providerUrl: text('provider_url'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedByUserId: uuid('updated_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    unique('configuration_assets_object_key_unique').on(table.objectKey),
    check(
      'configuration_assets_purpose_check',
      sql`${table.purpose} in ('mcash_icon', 'splash_screen')`
    ),
    check(
      'configuration_assets_content_type_check',
      sql`${table.contentType} in ('image/png', 'image/jpeg', 'image/webp')`
    ),
    check(
      'configuration_assets_size_check',
      sql`${table.byteSize} > 0 and ${table.byteSize} <= 15728640`
    ),
    check(
      'configuration_assets_dimensions_check',
      sql`(${table.width} is null and ${table.height} is null) or (${table.width} > 0 and ${table.height} > 0)`
    ),
    check(
      'configuration_assets_hash_check',
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      'configuration_assets_scan_check',
      sql`${table.scanStatus} in ('pending', 'clean', 'rejected')`
    ),
    check(
      'configuration_assets_status_check',
      sql`${table.status} in ('staged', 'ready', 'publishing', 'published', 'failed', 'retired')`
    ),
    check(
      'configuration_assets_ready_check',
      sql`${table.status} not in ('ready', 'publishing', 'published') or ${table.scanStatus} = 'clean'`
    ),
    index('configuration_assets_distributor_status_idx').on(
      table.distributorOrganizationId,
      table.status,
      table.createdAt
    ),
  ]
);

export const providerCommandIntents = internalSchema.table(
  'provider_command_intents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    scopeType: varchar('scope_type', { length: 24 })
      .$type<ProviderCommandScopeType>()
      .notNull()
      .default('distributor'),
    distributorOrganizationId: uuid('distributor_organization_id')
      .references(() => organizations.id, { onDelete: 'restrict' }),
    configurationVersionId: uuid('configuration_version_id').references(
      () => configurationVersions.id,
      { onDelete: 'restrict' }
    ),
    providerFeatureVersionId: uuid('provider_feature_version_id').references(
      (): AnyPgColumn => providerFeatureVersions.id,
      { onDelete: 'restrict' }
    ),
    providerWebhookVersionId: uuid('provider_webhook_version_id').references(
      (): AnyPgColumn => providerWebhookVersions.id,
      { onDelete: 'restrict' }
    ),
    providerGatedIntentId: uuid('provider_gated_intent_id').references(
      (): AnyPgColumn => providerGatedIntents.id,
      { onDelete: 'restrict' }
    ),
    commandKind: varchar('command_kind', { length: 48 })
      .$type<ProviderCommandKind>()
      .notNull(),
    operationKey: varchar('operation_key', { length: 240 }).notNull(),
    flagKey: varchar('flag_key', { length: 120 }).notNull(),
    aggregateType: varchar('aggregate_type', { length: 48 }).notNull(),
    aggregateExternalId: uuid('aggregate_external_id').notNull(),
    idempotencyKey: uuid('idempotency_key').notNull(),
    inputHash: varchar('input_hash', { length: 64 }).notNull(),
    safeInput: jsonb('safe_input').$type<SafeJson>().notNull(),
    status: varchar('status', { length: 24 })
      .$type<ProviderCommandStatus>()
      .notNull()
      .default('prepared'),
    mappingSetId: uuid('mapping_set_id')
      .references(() => mCardsMappingSets.id, { onDelete: 'restrict' }),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    dispatchCount: integer('dispatch_count').notNull().default(0),
    providerResponseHash: varchar('provider_response_hash', { length: 64 }),
    safeProviderResult: jsonb('safe_provider_result').$type<SafeJson>(),
    errorCode: varchar('error_code', { length: 100 }),
    requestEvidence: jsonb('request_evidence').$type<SafeJson>(),
    reconciliationStatus: varchar('reconciliation_status', { length: 24 })
      .$type<ProviderCommandReconciliationStatus>()
      .notNull()
      .default('not_started'),
    safeReadback: jsonb('safe_readback').$type<SafeJson>(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    dispatchedAt: timestamp('dispatched_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    reconciledAt: timestamp('reconciled_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('provider_command_intents_actor_idempotency_unique').on(
      table.createdByUserId,
      table.operationKey,
      table.idempotencyKey
    ),
    check(
      'provider_command_intents_kind_check',
      sql`${table.commandKind} in ('distributor_styling', 'distributor_feature_add', 'distributor_feature_update', 'distributor_feature_remove', 'distributor_feature_order', 'distributor_asset_publish', 'admin_feature_create', 'admin_feature_update', 'admin_feature_asset_publish', 'admin_feature_asset_remove', 'admin_feature_distribution_update', 'admin_feature_syndication_update', 'admin_feature_syndication_remove', 'marketer_assignment_create', 'marketer_assignment_update', 'marketer_assignment_remove', 'marketer_syndication_settings_update', 'cardholder_profile_update', 'card_status_update', 'webhook_create', 'webhook_update', 'webhook_delete')`
    ),
    check(
      'provider_command_intents_scope_check',
      sql`${table.scopeType} in ('distributor', 'platform')`
    ),
    check(
      'provider_command_intents_scope_shape_check',
      sql`(${table.scopeType} = 'distributor' and ${table.distributorOrganizationId} is not null and ${table.mappingSetId} is not null) or (${table.scopeType} = 'platform' and ${table.distributorOrganizationId} is null and ${table.mappingSetId} is null and ${table.configurationVersionId} is null)`
    ),
    check(
      'provider_command_intents_authority_shape_check',
      sql`((${table.commandKind} like 'distributor_%' or ${table.commandKind} in ('cardholder_profile_update', 'card_status_update')) and ${table.scopeType} = 'distributor' and ${table.providerFeatureVersionId} is null and ${table.providerWebhookVersionId} is null and ${table.providerGatedIntentId} is null) or (${table.commandKind} = 'admin_feature_create' and ${table.scopeType} = 'platform' and ${table.providerFeatureVersionId} is null and ${table.providerWebhookVersionId} is null and ${table.providerGatedIntentId} is null) or ((${table.commandKind} like 'admin_feature_%' and ${table.commandKind} <> 'admin_feature_create') and ${table.scopeType} = 'platform' and ${table.providerFeatureVersionId} is not null and ${table.providerWebhookVersionId} is null and ${table.providerGatedIntentId} is null) or (${table.commandKind} like 'marketer_%' and ${table.scopeType} = 'platform' and ${table.providerFeatureVersionId} is null and ${table.providerWebhookVersionId} is null and ${table.providerGatedIntentId} is not null) or (${table.commandKind} like 'webhook_%' and ${table.scopeType} = 'platform' and ${table.providerFeatureVersionId} is null and ${table.providerWebhookVersionId} is not null and ${table.providerGatedIntentId} is null)`
    ),
    check(
      'provider_command_intents_status_check',
      sql`${table.status} in ('prepared', 'dispatching', 'succeeded', 'failed', 'ambiguous', 'reconciled')`
    ),
    check(
      'provider_command_intents_dispatch_check',
      sql`${table.dispatchCount} between 0 and 1 and (${table.dispatchCount} = 0) = (${table.dispatchedAt} is null)`
    ),
    check(
      'provider_command_intents_hash_check',
      sql`${table.inputHash} ~ '^[0-9a-f]{64}$' and (${table.providerResponseHash} is null or ${table.providerResponseHash} ~ '^[0-9a-f]{64}$')`
    ),
    check(
      'provider_command_intents_reconciliation_check',
      sql`${table.reconciliationStatus} in ('not_started', 'pending', 'matched', 'divergent', 'manual_required')`
    ),
    index('provider_command_intents_distributor_status_idx').on(
      table.distributorOrganizationId,
      table.status,
      table.createdAt
    ),
    index('provider_command_intents_aggregate_idx').on(
      table.aggregateType,
      table.aggregateExternalId,
      table.createdAt
    ),
    index('provider_command_intents_platform_idx').on(
      table.scopeType,
      table.connectionId,
      table.status,
      table.createdAt
    ),
  ]
);

/**
 * Platform-approved identity bridge between a local entitlement key and the
 * corresponding provider feature on one connection. Provider UUIDs are never
 * accepted as browser authority.
 */
export const providerFeatureCatalogLinks = internalSchema.table(
  'provider_feature_catalog_links',
  {
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    featureKey: varchar('feature_key', { length: 120 })
      .notNull()
      .references(() => featureCatalog.key, { onDelete: 'restrict' }),
    providerFeatureExternalId: uuid('provider_feature_external_id').notNull(),
    status: varchar('status', { length: 24 }).notNull().default('active'),
    lastObservedMetadata: jsonb('last_observed_metadata').$type<SafeJson>(),
    lastObservedAt: timestamp('last_observed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedByUserId: uuid('updated_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    primaryKey({
      name: 'provider_feature_catalog_links_pk',
      columns: [table.connectionId, table.featureKey],
    }),
    unique('provider_feature_catalog_links_provider_unique').on(
      table.connectionId,
      table.providerFeatureExternalId
    ),
    check(
      'provider_feature_catalog_links_status_check',
      sql`${table.status} in ('active', 'unavailable', 'retired')`
    ),
    index('provider_feature_catalog_links_status_idx').on(
      table.connectionId,
      table.status
    ),
  ]
);

/**
 * Connection-scoped, provider-authoritative feature catalog mirror. Local
 * policy keys are generated automatically and remain an implementation detail
 * used by the entitlement and audit models.
 */
export const providerFeatureCatalogItems = internalSchema.table(
  'provider_feature_catalog_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    providerFeatureExternalId: uuid('provider_feature_external_id').notNull(),
    localFeatureKey: varchar('local_feature_key', { length: 120 })
      .notNull()
      .references(() => featureCatalog.key, { onDelete: 'restrict' }),
    displayTitle: varchar('display_title', { length: 160 }).notNull(),
    displaySubtitle: varchar('display_subtitle', { length: 240 }),
    displayDescription: text('display_description'),
    category: varchar('category', { length: 160 }),
    providerType: varchar('provider_type', { length: 100 }),
    providerSubtype: varchar('provider_subtype', { length: 100 }),
    providerStatus: varchar('provider_status', { length: 100 }),
    unrestricted: boolean('unrestricted').notNull().default(false),
    sortOrder: integer('sort_order'),
    metadata: jsonb('metadata').$type<SafeJson>().notNull(),
    metadataHash: varchar('metadata_hash', { length: 64 }).notNull(),
    present: boolean('present').notNull().default(true),
    lastSyncId: uuid('last_sync_id').notNull(),
    lastObservedAt: timestamp('last_observed_at', { withTimezone: true })
      .notNull(),
    unavailableAt: timestamp('unavailable_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedByUserId: uuid('updated_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    unique('provider_feature_catalog_items_provider_unique').on(
      table.connectionId,
      table.providerFeatureExternalId
    ),
    unique('provider_feature_catalog_items_local_unique').on(
      table.connectionId,
      table.localFeatureKey
    ),
    check(
      'provider_feature_catalog_items_hash_check',
      sql`${table.metadataHash} ~ '^[0-9a-f]{64}$'`
    ),
    index('provider_feature_catalog_items_browse_idx').on(
      table.connectionId,
      table.present,
      table.category,
      table.displayTitle
    ),
    index('provider_feature_catalog_items_sync_idx').on(
      table.connectionId,
      table.lastSyncId
    ),
  ]
);

/**
 * One mutable, optimistic platform draft per explicitly linked provider
 * feature. It is desired state only and is never provider publication
 * authority until captured in an immutable approved version.
 */
export const providerFeatureDrafts = internalSchema.table(
  'provider_feature_drafts',
  {
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    featureKey: varchar('feature_key', { length: 120 })
      .notNull()
      .references(() => featureCatalog.key, { onDelete: 'restrict' }),
    providerFeatureExternalId: uuid('provider_feature_external_id').notNull(),
    revision: integer('revision').notNull().default(1),
    schemaVersion: integer('schema_version').notNull().default(1),
    document: jsonb('document')
      .$type<ProviderFeatureControlDocument>()
      .notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedByUserId: uuid('updated_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    primaryKey({
      name: 'provider_feature_drafts_pk',
      columns: [table.connectionId, table.featureKey],
    }),
    check(
      'provider_feature_drafts_revision_check',
      sql`${table.revision} > 0 and ${table.schemaVersion} = 1`
    ),
    check(
      'provider_feature_drafts_hash_check',
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
  ]
);

/** Immutable approved snapshots used as provider command authority. */
export const providerFeatureVersions = internalSchema.table(
  'provider_feature_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    featureKey: varchar('feature_key', { length: 120 })
      .notNull()
      .references(() => featureCatalog.key, { onDelete: 'restrict' }),
    providerFeatureExternalId: uuid('provider_feature_external_id').notNull(),
    version: integer('version').notNull(),
    schemaVersion: integer('schema_version').notNull().default(1),
    document: jsonb('document')
      .$type<ProviderFeatureControlDocument>()
      .notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    approvalReason: text('approval_reason').notNull(),
    approvedAt: timestamp('approved_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    approvedByUserId: uuid('approved_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    unique('provider_feature_versions_number_unique').on(
      table.connectionId,
      table.featureKey,
      table.version
    ),
    unique('provider_feature_versions_content_unique').on(
      table.connectionId,
      table.featureKey,
      table.contentHash
    ),
    check(
      'provider_feature_versions_shape_check',
      sql`${table.version} > 0 and ${table.schemaVersion} = 1 and length(${table.approvalReason}) between 8 and 2000`
    ),
    check(
      'provider_feature_versions_hash_check',
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
    index('provider_feature_versions_feature_idx').on(
      table.connectionId,
      table.featureKey,
      table.approvedAt
    ),
  ]
);

export const providerFeatureAssets = internalSchema.table(
  'provider_feature_assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    featureKey: varchar('feature_key', { length: 120 })
      .notNull()
      .references(() => featureCatalog.key, { onDelete: 'restrict' }),
    providerFeatureExternalId: uuid('provider_feature_external_id').notNull(),
    purpose: varchar('purpose', { length: 40 })
      .$type<ProviderFeatureAssetPurpose>()
      .notNull(),
    objectKey: varchar('object_key', { length: 320 }).notNull(),
    originalFileName: varchar('original_file_name', { length: 240 }).notNull(),
    contentType: varchar('content_type', { length: 80 }).notNull(),
    byteSize: integer('byte_size').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    scanStatus: varchar('scan_status', { length: 24 })
      .$type<ConfigurationAssetScanStatus>()
      .notNull()
      .default('pending'),
    scanEvidenceReference: varchar('scan_evidence_reference', { length: 240 }),
    scannedAt: timestamp('scanned_at', { withTimezone: true }),
    status: varchar('status', { length: 24 })
      .$type<ConfigurationAssetStatus>()
      .notNull()
      .default('staged'),
    providerResourceExternalId: uuid('provider_resource_external_id'),
    providerUrl: text('provider_url'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedByUserId: uuid('updated_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    unique('provider_feature_assets_object_key_unique').on(table.objectKey),
    check(
      'provider_feature_assets_purpose_check',
      sql`${table.purpose} in ('display_icon', 'secondary_display_icon', 'feature_campaign_image', 'banner_image')`
    ),
    check(
      'provider_feature_assets_content_type_check',
      sql`${table.contentType} in ('image/png', 'image/jpeg', 'image/webp', 'image/gif')`
    ),
    check(
      'provider_feature_assets_size_check',
      sql`${table.byteSize} > 0 and ${table.byteSize} <= 5242880`
    ),
    check(
      'provider_feature_assets_dimensions_check',
      sql`${table.width} > 0 and ${table.height} > 0`
    ),
    check(
      'provider_feature_assets_hash_check',
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      'provider_feature_assets_scan_check',
      sql`${table.scanStatus} in ('pending', 'clean', 'rejected')`
    ),
    check(
      'provider_feature_assets_status_check',
      sql`${table.status} in ('staged', 'ready', 'publishing', 'published', 'failed', 'retired')`
    ),
    check(
      'provider_feature_assets_ready_check',
      sql`${table.status} not in ('ready', 'publishing', 'published') or ${table.scanStatus} = 'clean'`
    ),
    check(
      'provider_feature_assets_published_check',
      sql`${table.status} <> 'published' or ${table.providerUrl} is not null`
    ),
    index('provider_feature_assets_feature_idx').on(
      table.connectionId,
      table.featureKey,
      table.status,
      table.createdAt
    ),
  ]
);

/** Current authoritative read-back for impact previews and drift checks. */
export const providerFeatureProjections = internalSchema.table(
  'provider_feature_projections',
  {
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    featureKey: varchar('feature_key', { length: 120 })
      .notNull()
      .references(() => featureCatalog.key, { onDelete: 'restrict' }),
    providerFeatureExternalId: uuid('provider_feature_external_id').notNull(),
    safeProviderState: jsonb('safe_provider_state')
      .$type<SafeJson>()
      .notNull(),
    requestEvidence: jsonb('request_evidence').$type<SafeJson>().notNull(),
    observedAt: timestamp('observed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastCommandId: uuid('last_command_id').references(
      () => providerCommandIntents.id,
      { onDelete: 'restrict' }
    ),
  },
  (table) => [
    primaryKey({
      name: 'provider_feature_projections_pk',
      columns: [table.connectionId, table.featureKey],
    }),
  ]
);

/** Replaceable pointer to the last fully reconciled approved feature version. */
export const providerFeaturePublications = internalSchema.table(
  'provider_feature_publications',
  {
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    featureKey: varchar('feature_key', { length: 120 })
      .notNull()
      .references(() => featureCatalog.key, { onDelete: 'restrict' }),
    versionId: uuid('version_id')
      .notNull()
      .references(() => providerFeatureVersions.id, { onDelete: 'restrict' }),
    commandId: uuid('command_id')
      .notNull()
      .references(() => providerCommandIntents.id, { onDelete: 'restrict' }),
    publishedAt: timestamp('published_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    publishedByUserId: uuid('published_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    primaryKey({
      name: 'provider_feature_publications_pk',
      columns: [table.connectionId, table.featureKey],
    }),
  ]
);

/**
 * Mutable provider read model for the current bundle on an explicitly mapped
 * card. It is evidence, not entitlement or desired-state authority.
 */
export const providerFeatureBundleProjections = internalSchema.table(
  'provider_feature_bundle_projections',
  {
    mappingSetId: uuid('mapping_set_id')
      .notNull()
      .references(() => mCardsMappingSets.id, { onDelete: 'restrict' }),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    distributorCardExternalId: uuid('distributor_card_external_id').notNull(),
    featureKey: varchar('feature_key', { length: 120 })
      .notNull()
      .references(() => featureCatalog.key, { onDelete: 'restrict' }),
    providerFeatureExternalId: uuid('provider_feature_external_id').notNull(),
    bundledFeatureExternalId: uuid('bundled_feature_external_id'),
    bundled: boolean('bundled').notNull().default(false),
    sortOrder: integer('sort_order'),
    safeProviderState: jsonb('safe_provider_state')
      .$type<SafeJson>()
      .notNull()
      .default({}),
    observedAt: timestamp('observed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    requestEvidence: jsonb('request_evidence').$type<SafeJson>().notNull(),
  },
  (table) => [
    primaryKey({
      name: 'provider_feature_bundle_projections_pk',
      columns: [
        table.mappingSetId,
        table.distributorCardExternalId,
        table.featureKey,
      ],
    }),
    unique('provider_feature_bundle_projection_bundle_unique').on(
      table.connectionId,
      table.bundledFeatureExternalId
    ),
    check(
      'provider_feature_bundle_projection_order_check',
      sql`${table.sortOrder} is null or ${table.sortOrder} >= 0`
    ),
    check(
      'provider_feature_bundle_projection_identity_check',
      sql`(${table.bundled} and ${table.bundledFeatureExternalId} is not null) or (not ${table.bundled})`
    ),
    index('provider_feature_bundle_projection_distributor_idx').on(
      table.distributorOrganizationId,
      table.distributorCardExternalId,
      table.sortOrder
    ),
  ]
);

/**
 * Durable product-level reconciliation authority. One immutable desired
 * configuration and reviewed mapping set fans out into one child plan per
 * mapped Distributor card.
 */
export const providerFeatureReconciliations = internalSchema.table(
  'provider_feature_reconciliations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    mappingSetId: uuid('mapping_set_id')
      .notNull()
      .references(() => mCardsMappingSets.id, { onDelete: 'restrict' }),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    configurationVersionId: uuid('configuration_version_id')
      .notNull()
      .references(() => configurationVersions.id, { onDelete: 'restrict' }),
    configurationHash: varchar('configuration_hash', { length: 64 }).notNull(),
    mappingRevision: integer('mapping_revision').notNull(),
    mappedCardIds: jsonb('mapped_card_ids').$type<string[]>().notNull(),
    desiredModules: jsonb('desired_modules')
      .$type<Array<{ key: string; installState: 'available' | 'preinstalled'; order: number }>>()
      .notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 200 }).notNull(),
    inputHash: varchar('input_hash', { length: 64 }).notNull(),
    status: varchar('status', { length: 24 })
      .$type<ProviderFeatureReconciliationStatus>()
      .notNull()
      .default('planning'),
    totalCards: integer('total_cards').notNull(),
    completedCards: integer('completed_cards').notNull().default(0),
    lastErrorCode: varchar('last_error_code', { length: 100 }),
    lastErrorDetail: varchar('last_error_detail', { length: 500 }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('provider_feature_reconciliations_idempotency_unique').on(
      table.distributorOrganizationId,
      table.idempotencyKey
    ),
    check(
      'provider_feature_reconciliations_hash_check',
      sql`${table.configurationHash} ~ '^[0-9a-f]{64}$' and ${table.inputHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      'provider_feature_reconciliations_status_check',
      sql`${table.status} in ('planning', 'running', 'partial', 'reconciled', 'failed', 'ambiguous')`
    ),
    check(
      'provider_feature_reconciliations_counts_check',
      sql`${table.totalCards} > 0 and ${table.completedCards} >= 0 and ${table.completedCards} <= ${table.totalCards}`
    ),
    index('provider_feature_reconciliations_distributor_idx').on(
      table.distributorOrganizationId,
      table.status,
      table.updatedAt
    ),
  ]
);

export const providerFeatureReconciliationCards = internalSchema.table(
  'provider_feature_reconciliation_cards',
  {
    reconciliationId: uuid('reconciliation_id')
      .notNull()
      .references(() => providerFeatureReconciliations.id, {
        onDelete: 'restrict',
      }),
    distributorCardExternalId: uuid('distributor_card_external_id').notNull(),
    plan: jsonb('plan').$type<Record<string, unknown>[]>().notNull(),
    planHash: varchar('plan_hash', { length: 64 }).notNull(),
    status: varchar('status', { length: 24 })
      .$type<ProviderFeatureReconciliationCardStatus>()
      .notNull()
      .default('pending'),
    commandIds: jsonb('command_ids').$type<string[]>().notNull().default([]),
    completedSteps: integer('completed_steps').notNull().default(0),
    lastErrorCode: varchar('last_error_code', { length: 100 }),
    lastErrorDetail: varchar('last_error_detail', { length: 500 }),
    safeEvidence: jsonb('safe_evidence').$type<SafeJson>().notNull().default({}),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'provider_feature_reconciliation_cards_pk',
      columns: [table.reconciliationId, table.distributorCardExternalId],
    }),
    check(
      'provider_feature_reconciliation_cards_hash_check',
      sql`${table.planHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      'provider_feature_reconciliation_cards_status_check',
      sql`${table.status} in ('pending', 'running', 'reconciled', 'action_required', 'failed')`
    ),
    check(
      'provider_feature_reconciliation_cards_steps_check',
      sql`${table.completedSteps} >= 0`
    ),
    index('provider_feature_reconciliation_cards_status_idx').on(
      table.reconciliationId,
      table.status,
      table.updatedAt
    ),
  ]
);

/**
 * Immutable local desired-state requests for provider mutations that are
 * blocked by an explicit external policy or contract gate. These records make
 * the intended chain reviewable without creating a hidden dispatch path.
 */
export const providerGatedIntents = internalSchema.table(
  'provider_gated_intents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    intentKind: varchar('intent_kind', { length: 40 })
      .$type<GatedProviderIntentKind>()
      .notNull(),
    partnerOrganizationId: uuid('partner_organization_id').references(
      () => organizations.id,
      { onDelete: 'restrict' }
    ),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    mappingSetId: uuid('mapping_set_id')
      .notNull()
      .references(() => mCardsMappingSets.id, { onDelete: 'restrict' }),
    agencyMarketerMappingId: uuid('agency_marketer_mapping_id').references(
      () => agencyMarketerMappings.id,
      { onDelete: 'restrict' }
    ),
    aggregateExternalId: uuid('aggregate_external_id').notNull(),
    schemaVersion: integer('schema_version').notNull().default(1),
    document: jsonb('document')
      .$type<GatedProviderIntentDocument>()
      .notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    status: varchar('status', { length: 24 })
      .$type<GatedProviderIntentStatus>()
      .notNull()
      .default('blocked'),
    gateCode: varchar('gate_code', { length: 24 }).notNull(),
    safePreflight: jsonb('safe_preflight').$type<SafeJson>().notNull(),
    requestNote: text('request_note').notNull(),
    requestedAt: timestamp('requested_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    requestedByUserId: uuid('requested_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    reviewNote: text('review_note'),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'provider_gated_intents_kind_check',
      sql`${table.intentKind} in ('marketer_assignment', 'currency_restrictions', 'round_up')`
    ),
    check(
      'provider_gated_intents_status_check',
      sql`${table.status} in ('requested', 'approved', 'rejected', 'blocked', 'superseded')`
    ),
    check(
      'provider_gated_intents_hash_check',
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$' and ${table.schemaVersion} = 1`
    ),
    check(
      'provider_gated_intents_scope_check',
      sql`(${table.intentKind} = 'marketer_assignment' and ${table.partnerOrganizationId} is not null and ${table.agencyMarketerMappingId} is not null) or (${table.intentKind} <> 'marketer_assignment' and ${table.partnerOrganizationId} is null and ${table.agencyMarketerMappingId} is null)`
    ),
    check(
      'provider_gated_intents_review_check',
      sql`(${table.status} in ('approved', 'rejected')) = (${table.reviewedAt} is not null and ${table.reviewedByUserId} is not null and ${table.reviewNote} is not null)`
    ),
    unique('provider_gated_intents_content_unique').on(
      table.intentKind,
      table.distributorOrganizationId,
      table.aggregateExternalId,
      table.contentHash
    ),
    index('provider_gated_intents_distributor_idx').on(
      table.distributorOrganizationId,
      table.intentKind,
      table.requestedAt
    ),
    index('provider_gated_intents_platform_idx').on(
      table.connectionId,
      table.status,
      table.requestedAt
    ),
  ]
);

/**
 * Mutable reconciliation root for one provider webhook subscription. Secret
 * material never enters this table; only provider identities and status do.
 */
export const providerWebhookSubscriptions = internalSchema.table(
  'provider_webhook_subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => externalConnections.id, { onDelete: 'restrict' }),
    providerWebhookExternalId: uuid('provider_webhook_external_id'),
    status: varchar('status', { length: 24 })
      .$type<ProviderWebhookStatus>()
      .notNull()
      .default('draft'),
    revision: integer('revision').notNull().default(0),
    lastReconciledAt: timestamp('last_reconciled_at', {
      withTimezone: true,
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedByUserId: uuid('updated_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    check(
      'provider_webhook_subscriptions_status_check',
      sql`${table.status} in ('draft', 'active', 'inactive', 'deleted', 'ambiguous')`
    ),
    check(
      'provider_webhook_subscriptions_revision_check',
      sql`${table.revision} >= 0`
    ),
    unique('provider_webhook_subscriptions_provider_unique').on(
      table.connectionId,
      table.providerWebhookExternalId
    ),
    index('provider_webhook_subscriptions_connection_idx').on(
      table.connectionId,
      table.status,
      table.updatedAt
    ),
  ]
);

/** Immutable, secret-reference-only desired state for one webhook command. */
export const providerWebhookVersions = internalSchema.table(
  'provider_webhook_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    subscriptionId: uuid('subscription_id')
      .notNull()
      .references(() => providerWebhookSubscriptions.id, {
        onDelete: 'restrict',
      }),
    version: integer('version').notNull(),
    action: varchar('action', { length: 16 })
      .$type<ProviderWebhookAction>()
      .notNull(),
    schemaVersion: integer('schema_version').notNull().default(1),
    document: jsonb('document').$type<ProviderWebhookDesiredState>(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    unique('provider_webhook_versions_subscription_version_unique').on(
      table.subscriptionId,
      table.version
    ),
    check(
      'provider_webhook_versions_action_check',
      sql`${table.action} in ('create', 'update', 'delete')`
    ),
    check(
      'provider_webhook_versions_document_check',
      sql`(${table.action} = 'delete' and ${table.document} is null) or (${table.action} <> 'delete' and ${table.document} is not null)`
    ),
    check(
      'provider_webhook_versions_hash_check',
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$' and ${table.version} > 0 and ${table.schemaVersion} = 1`
    ),
    index('provider_webhook_versions_subscription_idx').on(
      table.subscriptionId,
      table.createdAt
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
