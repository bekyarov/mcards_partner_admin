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
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from '@/lib/db/schema/auth';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import { appSchema } from '@/platform/db/schemas';
import type {
  ConfigurationKind,
  ConfigurationVersionStatus,
  ModerationMode,
  ModerationSubmissionStatus,
} from '../../domain/configuration';
import type {
  EffectiveEntitlementStatus,
  EntitlementConstraints,
  EntitlementEffect,
  EntitlementGrantStatus,
  EntitlementSourceKind,
  EntitlementTransferBehavior,
} from '../../domain/entitlement';
import type {
  AgencyFeatureProviderOperation,
  AgencyFeatureProviderReconciliationStatus,
  AgencyFeaturePolicySource,
  FeatureCatalogPresentation,
  FeatureSurface,
} from '../../domain/feature-catalog';

type ConfigurationJson = Record<string, unknown>;

export const featureCatalog = appSchema.table(
  'feature_catalog',
  {
    key: varchar('key', { length: 120 }).primaryKey(),
    name: varchar('name', { length: 160 }).notNull(),
    description: text('description'),
    category: varchar('category', { length: 80 }).notNull(),
    surface: varchar('surface', { length: 32 })
      .$type<FeatureSurface>()
      .notNull()
      .default('configuration'),
    required: boolean('required').notNull().default(false),
    presentation: jsonb('presentation')
      .$type<FeatureCatalogPresentation>()
      .notNull()
      .default({}),
    availability: varchar('availability', { length: 24 })
      .notNull()
      .default('available'),
    configurationSchemaVersion: integer(
      'configuration_schema_version'
    ).notNull().default(1),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'feature_catalog_key_check',
      sql`${table.key} ~ '^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$'`
    ),
    check(
      'feature_catalog_availability_check',
      sql`${table.availability} in ('available', 'restricted', 'retired')`
    ),
    check(
      'feature_catalog_surface_check',
      sql`${table.surface} in ('configuration', 'operational_module', 'cardholder_app')`
    ),
    check(
      'feature_catalog_schema_version_check',
      sql`${table.configurationSchemaVersion} > 0`
    ),
    index('feature_catalog_category_idx').on(
      table.surface,
      table.category,
      table.availability
    ),
  ]
);

export const agencyFeaturePolicies = appSchema.table(
  'agency_feature_policies',
  {
    partnerOrganizationId: uuid('partner_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    featureKey: varchar('feature_key', { length: 120 })
      .notNull()
      .references(() => featureCatalog.key, { onDelete: 'restrict' }),
    allowed: boolean('allowed').notNull(),
    revision: integer('revision').notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    source: varchar('source', { length: 32 })
      .$type<AgencyFeaturePolicySource>()
      .notNull(),
    effectiveGrantIds: jsonb('effective_grant_ids')
      .$type<string[]>()
      .notNull()
      .default([]),
    transferBehavior: varchar('transfer_behavior', { length: 32 })
      .$type<EntitlementTransferBehavior>()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedByUserId: uuid('updated_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    primaryKey({
      name: 'agency_feature_policies_pk',
      columns: [
        table.partnerOrganizationId,
        table.distributorOrganizationId,
        table.featureKey,
      ],
    }),
    check(
      'agency_feature_policies_organization_check',
      sql`${table.partnerOrganizationId} <> ${table.distributorOrganizationId}`
    ),
    check('agency_feature_policies_revision_check', sql`${table.revision} > 0`),
    check(
      'agency_feature_policies_hash_check',
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      'agency_feature_policies_source_check',
      sql`${table.source} in ('provisioning', 'agency_management', 'governance_transfer')`
    ),
    check(
      'agency_feature_policies_transfer_behavior_check',
      sql`${table.transferBehavior} in ('retain', 'revoke', 'inherit_from_target', 'requires_review')`
    ),
    index('agency_feature_policies_distributor_idx').on(
      table.distributorOrganizationId,
      table.allowed,
      table.featureKey
    ),
  ]
);

export const agencyFeaturePolicyVersions = appSchema.table(
  'agency_feature_policy_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    partnerOrganizationId: uuid('partner_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    featureKey: varchar('feature_key', { length: 120 })
      .notNull()
      .references(() => featureCatalog.key, { onDelete: 'restrict' }),
    revision: integer('revision').notNull(),
    allowed: boolean('allowed').notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    source: varchar('source', { length: 32 })
      .$type<AgencyFeaturePolicySource>()
      .notNull(),
    effectiveGrantIds: jsonb('effective_grant_ids')
      .$type<string[]>()
      .notNull()
      .default([]),
    transferBehavior: varchar('transfer_behavior', { length: 32 })
      .$type<EntitlementTransferBehavior>()
      .notNull(),
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    unique('agency_feature_policy_versions_revision_unique').on(
      table.partnerOrganizationId,
      table.distributorOrganizationId,
      table.featureKey,
      table.revision
    ),
    check(
      'agency_feature_policy_versions_organization_check',
      sql`${table.partnerOrganizationId} <> ${table.distributorOrganizationId}`
    ),
    check(
      'agency_feature_policy_versions_revision_check',
      sql`${table.revision} > 0`
    ),
    check(
      'agency_feature_policy_versions_hash_check',
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      'agency_feature_policy_versions_source_check',
      sql`${table.source} in ('provisioning', 'agency_management', 'governance_transfer')`
    ),
    check(
      'agency_feature_policy_versions_transfer_behavior_check',
      sql`${table.transferBehavior} in ('retain', 'revoke', 'inherit_from_target', 'requires_review')`
    ),
    check(
      'agency_feature_policy_versions_reason_check',
      sql`length(${table.reason}) between 3 and 2000`
    ),
    index('agency_feature_policy_versions_history_idx').on(
      table.distributorOrganizationId,
      table.featureKey,
      table.revision
    ),
  ]
);

export const agencyFeatureProviderProjections = appSchema.table(
  'agency_feature_provider_projections',
  {
    partnerOrganizationId: uuid('partner_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    featureKey: varchar('feature_key', { length: 120 })
      .notNull()
      .references(() => featureCatalog.key, { onDelete: 'restrict' }),
    desiredAllowed: boolean('desired_allowed').notNull(),
    desiredRevision: integer('desired_revision').notNull(),
    desiredContentHash: varchar('desired_content_hash', { length: 64 }).notNull(),
    source: varchar('source', { length: 32 })
      .$type<AgencyFeaturePolicySource>()
      .notNull(),
    effectiveGrantIds: jsonb('effective_grant_ids')
      .$type<string[]>()
      .notNull()
      .default([]),
    transferBehavior: varchar('transfer_behavior', { length: 32 })
      .$type<EntitlementTransferBehavior>()
      .notNull(),
    expectedOperation: varchar('expected_operation', { length: 48 })
      .$type<AgencyFeatureProviderOperation>()
      .notNull(),
    reconciliationStatus: varchar('reconciliation_status', { length: 40 })
      .$type<AgencyFeatureProviderReconciliationStatus>()
      .notNull(),
    connectionId: uuid('connection_id'),
    agencyMarketerMappingId: uuid('agency_marketer_mapping_id'),
    mappingSetId: uuid('mapping_set_id'),
    providerFeatureId: uuid('provider_feature_id'),
    providerSyndicationId: uuid('provider_syndication_id'),
    providerDistributorId: uuid('provider_distributor_id'),
    providerAssignmentId: uuid('provider_assignment_id'),
    lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true }),
    lastEvidence: jsonb('last_evidence').$type<Record<string, unknown> | null>(),
    safeErrorCode: varchar('safe_error_code', { length: 100 }),
    safeErrorMessage: varchar('safe_error_message', { length: 500 }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedByUserId: uuid('updated_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    primaryKey({
      name: 'agency_feature_provider_projections_pk',
      columns: [
        table.partnerOrganizationId,
        table.distributorOrganizationId,
        table.featureKey,
      ],
    }),
    check(
      'agency_feature_provider_projections_revision_check',
      sql`${table.desiredRevision} > 0`
    ),
    check(
      'agency_feature_provider_projections_hash_check',
      sql`${table.desiredContentHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      'agency_feature_provider_projections_operation_check',
      sql`${table.expectedOperation} in ('read_only_observation', 'admin_syndication_reconcile', 'marketer_assignment_reconcile', 'distributor_card_reconcile', 'distributor_card_cleanup')`
    ),
    check(
      'agency_feature_provider_projections_status_check',
      sql`${table.reconciliationStatus} in ('mapping_required', 'admin_required', 'assignment_required', 'card_reconciliation_required', 'cleanup_pending', 'reconciled', 'divergent', 'blocked')`
    ),
    index('agency_feature_provider_projections_status_idx').on(
      table.reconciliationStatus,
      table.expectedOperation,
      table.updatedAt
    ),
    index('agency_feature_provider_projections_distributor_idx').on(
      table.distributorOrganizationId,
      table.featureKey
    ),
  ]
);

export const entitlementGrants = appSchema.table(
  'entitlement_grants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    subjectOrganizationId: uuid('subject_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    featureKey: varchar('feature_key', { length: 120 })
      .notNull()
      .references(() => featureCatalog.key, { onDelete: 'restrict' }),
    sourceKind: varchar('source_kind', { length: 24 })
      .$type<EntitlementSourceKind>()
      .notNull(),
    sourceOrganizationId: uuid('source_organization_id').references(
      () => organizations.id,
      { onDelete: 'restrict' }
    ),
    sourceReference: varchar('source_reference', { length: 240 }).notNull(),
    effect: varchar('effect', { length: 16 })
      .$type<EntitlementEffect>()
      .notNull()
      .default('allow'),
    priority: integer('priority').notNull().default(0),
    status: varchar('status', { length: 24 })
      .$type<EntitlementGrantStatus>()
      .notNull()
      .default('active'),
    transferBehavior: varchar('transfer_behavior', { length: 32 })
      .$type<EntitlementTransferBehavior>()
      .notNull(),
    validFrom: timestamp('valid_from', { withTimezone: true })
      .notNull()
      .defaultNow(),
    validUntil: timestamp('valid_until', { withTimezone: true }),
    constraintSchemaVersion: integer('constraint_schema_version')
      .notNull()
      .default(1),
    constraintHash: varchar('constraint_hash', { length: 64 }).notNull(),
    constraints: jsonb('constraints')
      .$type<EntitlementConstraints>()
      .notNull()
      .default({}),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
  },
  (table) => [
    check(
      'entitlement_grants_source_kind_check',
      sql`${table.sourceKind} in ('platform', 'partner', 'distributor')`
    ),
    check(
      'entitlement_grants_source_shape_check',
      sql`(${table.sourceKind} = 'platform') = (${table.sourceOrganizationId} is null)`
    ),
    check(
      'entitlement_grants_effect_check',
      sql`${table.effect} in ('allow', 'deny')`
    ),
    check(
      'entitlement_grants_priority_check',
      sql`${table.priority} between -100000 and 100000`
    ),
    check(
      'entitlement_grants_status_check',
      sql`${table.status} in ('active', 'suspended', 'revoked', 'pending_review')`
    ),
    check(
      'entitlement_grants_transfer_behavior_check',
      sql`${table.transferBehavior} in ('retain', 'revoke', 'inherit_from_target', 'requires_review')`
    ),
    check(
      'entitlement_grants_valid_period_check',
      sql`${table.validUntil} is null or ${table.validUntil} > ${table.validFrom}`
    ),
    check(
      'entitlement_grants_constraint_hash_check',
      sql`${table.constraintHash} ~ '^[0-9a-f]{64}$' and ${table.constraintSchemaVersion} > 0`
    ),
    unique('entitlement_grants_provenance_unique').on(
      table.subjectOrganizationId,
      table.featureKey,
      table.sourceKind,
      table.sourceReference
    ),
    index('entitlement_grants_effective_lookup_idx').on(
      table.subjectOrganizationId,
      table.featureKey,
      table.status,
      table.validFrom,
      table.validUntil
    ),
    index('entitlement_grants_source_organization_idx').on(
      table.sourceOrganizationId,
      table.status
    ),
  ]
);

export const entitlementGrantEvents = appSchema.table(
  'entitlement_grant_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    grantId: uuid('grant_id')
      .notNull()
      .references(() => entitlementGrants.id, { onDelete: 'restrict' }),
    fromStatus: varchar('from_status', { length: 24 })
      .$type<EntitlementGrantStatus>(),
    toStatus: varchar('to_status', { length: 24 })
      .$type<EntitlementGrantStatus>()
      .notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    source: varchar('source', { length: 80 }).notNull(),
    reason: text('reason'),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'entitlement_grant_events_from_status_check',
      sql`${table.fromStatus} is null or ${table.fromStatus} in ('active', 'suspended', 'revoked', 'pending_review')`
    ),
    check(
      'entitlement_grant_events_to_status_check',
      sql`${table.toStatus} in ('active', 'suspended', 'revoked', 'pending_review')`
    ),
    index('entitlement_grant_events_grant_time_idx').on(
      table.grantId,
      table.occurredAt
    ),
  ]
);

export const effectiveEntitlements = appSchema.table(
  'effective_entitlements',
  {
    subjectOrganizationId: uuid('subject_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    featureKey: varchar('feature_key', { length: 120 })
      .notNull()
      .references(() => featureCatalog.key, { onDelete: 'restrict' }),
    status: varchar('status', { length: 24 })
      .$type<EffectiveEntitlementStatus>()
      .notNull(),
    algorithmVersion: integer('algorithm_version').notNull(),
    sourceRevision: varchar('source_revision', { length: 64 }).notNull(),
    evaluatedAt: timestamp('evaluated_at', { withTimezone: true }).notNull(),
    nextRecomputeAt: timestamp('next_recompute_at', { withTimezone: true }),
    effectiveConstraints: jsonb('effective_constraints')
      .$type<EntitlementConstraints>()
      .notNull()
      .default({}),
  },
  (table) => [
    primaryKey({
      name: 'effective_entitlements_pk',
      columns: [table.subjectOrganizationId, table.featureKey],
    }),
    check(
      'effective_entitlements_status_check',
      sql`${table.status} in ('entitled', 'not_entitled', 'pending_review')`
    ),
    check(
      'effective_entitlements_revision_check',
      sql`${table.algorithmVersion} > 0 and ${table.sourceRevision} ~ '^[0-9a-f]{64}$'`
    ),
    index('effective_entitlements_status_idx').on(
      table.subjectOrganizationId,
      table.status
    ),
  ]
);

export const effectiveEntitlementSources = appSchema.table(
  'effective_entitlement_sources',
  {
    subjectOrganizationId: uuid('subject_organization_id').notNull(),
    featureKey: varchar('feature_key', { length: 120 }).notNull(),
    grantId: uuid('grant_id')
      .notNull()
      .references(() => entitlementGrants.id, { onDelete: 'restrict' }),
  },
  (table) => [
    primaryKey({
      name: 'effective_entitlement_sources_pk',
      columns: [
        table.subjectOrganizationId,
        table.featureKey,
        table.grantId,
      ],
    }),
    unique('effective_entitlement_sources_grant_unique').on(
      table.subjectOrganizationId,
      table.featureKey,
      table.grantId
    ),
  ]
);

export const distributorFeatures = appSchema.table(
  'distributor_features',
  {
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    featureKey: varchar('feature_key', { length: 120 })
      .notNull()
      .references(() => featureCatalog.key, { onDelete: 'restrict' }),
    enabled: boolean('enabled').notNull().default(false),
    configuration: jsonb('configuration')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
  },
  (table) => [
    primaryKey({
      name: 'distributor_features_pk',
      columns: [table.distributorOrganizationId, table.featureKey],
    }),
  ]
);

export const configurationRoots = appSchema.table(
  'configuration_roots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    kind: varchar('kind', { length: 40 })
      .$type<ConfigurationKind>()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    unique('configuration_roots_distributor_kind_unique').on(
      table.distributorOrganizationId,
      table.kind
    ),
    check(
      'configuration_roots_kind_check',
      sql`${table.kind} in ('brand', 'card_product', 'app_composition', 'benefit_program', 'currency_display', 'operational_settings')`
    ),
    index('configuration_roots_distributor_idx').on(
      table.distributorOrganizationId,
      table.kind
    ),
  ]
);

export const configurationDrafts = appSchema.table(
  'configuration_drafts',
  {
    rootId: uuid('root_id')
      .primaryKey()
      .references(() => configurationRoots.id, { onDelete: 'restrict' }),
    revision: integer('revision').notNull(),
    schemaVersion: integer('schema_version').notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    document: jsonb('document').$type<ConfigurationJson>().notNull(),
    provenance: jsonb('provenance')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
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
      'configuration_drafts_revision_check',
      sql`${table.revision} > 0 and ${table.schemaVersion} > 0`
    ),
    check(
      'configuration_drafts_hash_check',
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
  ]
);

export const configurationVersions = appSchema.table(
  'configuration_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    rootId: uuid('root_id')
      .notNull()
      .references(() => configurationRoots.id, { onDelete: 'restrict' }),
    version: integer('version').notNull(),
    sourceDraftRevision: integer('source_draft_revision').notNull(),
    schemaVersion: integer('schema_version').notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    document: jsonb('document').$type<ConfigurationJson>().notNull(),
    provenance: jsonb('provenance')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    status: varchar('status', { length: 24 })
      .$type<ConfigurationVersionStatus>()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    unique('configuration_versions_root_version_unique').on(
      table.rootId,
      table.version
    ),
    check(
      'configuration_versions_numbers_check',
      sql`${table.version} > 0 and ${table.sourceDraftRevision} > 0 and ${table.schemaVersion} > 0`
    ),
    check(
      'configuration_versions_hash_check',
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      'configuration_versions_status_check',
      sql`${table.status} in ('pending_review', 'approved', 'rejected', 'published', 'superseded')`
    ),
    index('configuration_versions_root_status_idx').on(
      table.rootId,
      table.status,
      table.version
    ),
  ]
);

export const moderationPolicies = appSchema.table(
  'moderation_policies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    configurationKind: varchar('configuration_kind', { length: 40 })
      .$type<ConfigurationKind | 'all'>()
      .notNull()
      .default('all'),
    mode: varchar('mode', { length: 24 })
      .$type<ModerationMode>()
      .notNull(),
    revision: integer('revision').notNull().default(1),
    validFrom: timestamp('valid_from', { withTimezone: true })
      .notNull()
      .defaultNow(),
    validUntil: timestamp('valid_until', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    unique('moderation_policies_organization_kind_revision_unique').on(
      table.organizationId,
      table.configurationKind,
      table.revision
    ),
    check(
      'moderation_policies_kind_check',
      sql`${table.configurationKind} in ('all', 'brand', 'card_product', 'app_composition', 'benefit_program', 'currency_display', 'operational_settings')`
    ),
    check(
      'moderation_policies_mode_check',
      sql`${table.mode} in ('direct', 'review_required')`
    ),
    check(
      'moderation_policies_validity_check',
      sql`${table.revision} > 0 and (${table.validUntil} is null or ${table.validUntil} > ${table.validFrom})`
    ),
    index('moderation_policies_resolution_idx').on(
      table.organizationId,
      table.configurationKind,
      table.validFrom,
      table.validUntil
    ),
  ]
);

export const moderationSubmissions = appSchema.table(
  'moderation_submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    rootId: uuid('root_id')
      .notNull()
      .references(() => configurationRoots.id, { onDelete: 'restrict' }),
    versionId: uuid('version_id')
      .notNull()
      .references(() => configurationVersions.id, { onDelete: 'restrict' }),
    policyId: uuid('policy_id').references(() => moderationPolicies.id, {
      onDelete: 'restrict',
    }),
    policyMode: varchar('policy_mode', { length: 24 })
      .$type<ModerationMode>()
      .notNull(),
    status: varchar('status', { length: 24 })
      .$type<ModerationSubmissionStatus>()
      .notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    submittedByUserId: uuid('submitted_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decidedByUserId: uuid('decided_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    decisionReason: text('decision_reason'),
  },
  (table) => [
    unique('moderation_submissions_version_unique').on(table.versionId),
    check(
      'moderation_submissions_policy_mode_check',
      sql`${table.policyMode} in ('direct', 'review_required')`
    ),
    check(
      'moderation_submissions_status_check',
      sql`${table.status} in ('pending', 'approved', 'rejected', 'superseded')`
    ),
    check(
      'moderation_submissions_decision_check',
      sql`(${table.status} in ('approved', 'rejected')) = (${table.decidedAt} is not null and ${table.decidedByUserId} is not null)`
    ),
    index('moderation_submissions_root_status_idx').on(
      table.rootId,
      table.status,
      table.submittedAt
    ),
  ]
);

export const moderationSubmissionEvents = appSchema.table(
  'moderation_submission_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    submissionId: uuid('submission_id')
      .notNull()
      .references(() => moderationSubmissions.id, { onDelete: 'restrict' }),
    fromStatus: varchar('from_status', { length: 24 })
      .$type<ModerationSubmissionStatus>(),
    toStatus: varchar('to_status', { length: 24 })
      .$type<ModerationSubmissionStatus>()
      .notNull(),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    reason: text('reason'),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'moderation_submission_events_from_status_check',
      sql`${table.fromStatus} is null or ${table.fromStatus} in ('pending', 'approved', 'rejected', 'superseded')`
    ),
    check(
      'moderation_submission_events_to_status_check',
      sql`${table.toStatus} in ('pending', 'approved', 'rejected', 'superseded')`
    ),
    index('moderation_submission_events_submission_idx').on(
      table.submissionId,
      table.occurredAt
    ),
  ]
);

export const configurationPublications = appSchema.table(
  'configuration_publications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    rootId: uuid('root_id')
      .notNull()
      .references(() => configurationRoots.id, { onDelete: 'restrict' }),
    versionId: uuid('version_id')
      .notNull()
      .references(() => configurationVersions.id, { onDelete: 'restrict' }),
    publicationNumber: integer('publication_number').notNull(),
    reason: text('reason'),
    providerPublicationStatus: varchar('provider_publication_status', {
      length: 24,
    }).notNull().default('not_requested'),
    publishedAt: timestamp('published_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    publishedByUserId: uuid('published_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    unique('configuration_publications_root_number_unique').on(
      table.rootId,
      table.publicationNumber
    ),
    check(
      'configuration_publications_number_check',
      sql`${table.publicationNumber} > 0`
    ),
    check(
      'configuration_publications_provider_status_check',
      sql`${table.providerPublicationStatus} in ('not_requested', 'pending', 'succeeded', 'failed', 'ambiguous')`
    ),
    index('configuration_publications_root_time_idx').on(
      table.rootId,
      table.publishedAt
    ),
  ]
);

export const publishedConfigurationProjections = appSchema.table(
  'published_configuration_projections',
  {
    rootId: uuid('root_id')
      .primaryKey()
      .references(() => configurationRoots.id, { onDelete: 'restrict' }),
    publicationId: uuid('publication_id')
      .notNull()
      .references(() => configurationPublications.id, {
        onDelete: 'restrict',
      }),
    versionId: uuid('version_id')
      .notNull()
      .references(() => configurationVersions.id, { onDelete: 'restrict' }),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    unique('published_configuration_publication_unique').on(
      table.publicationId
    ),
  ]
);
