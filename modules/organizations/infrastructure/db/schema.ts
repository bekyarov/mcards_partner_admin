import { relations, sql } from 'drizzle-orm';
import {
  check,
  boolean,
  foreignKey,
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
import { appSchema } from '@/platform/db/schemas';
import { auditColumns } from '@/platform/db/columns';
import {
  organizationRelationshipTypes,
  organizationTypes,
  type DistributorTransferStatus,
  type OrganizationStatus,
  type TransferApprovalDecision,
  type TransferApprovalSide,
  type TransferPreflightStatus,
  type TransferReconciliationComponent,
  type TransferReconciliationStatus,
} from '../../domain/organization';
import type {
  VerticalCatalogStatus,
  VerticalDefinition,
  VerticalVersionStatus,
} from '../../domain/vertical';

export const organizationTypeEnum = appSchema.enum(
  'organization_type',
  organizationTypes
);

export const organizationRelationshipTypeEnum = appSchema.enum(
  'organization_relationship_type',
  organizationRelationshipTypes
);

export const organizations = appSchema.table(
  'organizations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    type: organizationTypeEnum('type').notNull(),
    name: varchar('name', { length: 200 }).notNull(),
    slug: varchar('slug', { length: 100 }).notNull(),
    status: varchar('status', { length: 32 })
      .$type<OrganizationStatus>()
      .notNull()
      .default('active'),
    timeZone: varchar('time_zone', { length: 64 }).notNull().default('UTC'),
    defaultCurrency: varchar('default_currency', { length: 3 })
      .notNull()
      .default('USD'),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    ...auditColumns(),
  },
  (table) => [
    check(
      'organizations_status_check',
      sql`${table.status} in ('active', 'suspended', 'archived')`
    ),
    check(
      'organizations_default_currency_check',
      sql`${table.defaultCurrency} ~ '^[A-Z]{3}$'`
    ),
    check(
      'organizations_archived_state_check',
      sql`(${table.status} = 'archived') = (${table.archivedAt} is not null)`
    ),
    index('organizations_type_status_idx').on(table.type, table.status),
    uniqueIndex('organizations_slug_unique')
      .on(table.slug)
      .where(sql`${table.slug} is not null`),
    check(
      'organizations_slug_format_check',
      sql`${table.slug} is null or ${table.slug} ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'`
    ),
  ]
);

export const verticalCatalog = appSchema.table(
  'vertical_catalog',
  {
    key: varchar('key', { length: 64 }).primaryKey(),
    status: varchar('status', { length: 24 })
      .$type<VerticalCatalogStatus>()
      .notNull()
      .default('active'),
    currentPublishedVersionId: uuid('current_published_version_id'),
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    ...auditColumns(),
  },
  (table) => [
    check(
      'vertical_catalog_key_check',
      sql`${table.key} ~ '^[a-z][a-z0-9_]{1,63}$'`
    ),
    check(
      'vertical_catalog_status_check',
      sql`${table.status} in ('active', 'retired')`
    ),
    check(
      'vertical_catalog_retired_state_check',
      sql`(${table.status} = 'retired') = (${table.retiredAt} is not null)`
    ),
    index('vertical_catalog_status_idx').on(table.status, table.key),
  ]
);

export const verticalVersions = appSchema.table(
  'vertical_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    verticalKey: varchar('vertical_key', { length: 64 })
      .notNull()
      .references(() => verticalCatalog.key, { onDelete: 'restrict' }),
    version: integer('version').notNull(),
    schemaVersion: integer('schema_version').notNull(),
    status: varchar('status', { length: 24 })
      .$type<VerticalVersionStatus>()
      .notNull()
      .default('draft'),
    definition: jsonb('definition').$type<VerticalDefinition>().notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    publishedByUserId: uuid('published_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    ...auditColumns(),
  },
  (table) => [
    unique('vertical_versions_key_version_unique').on(
      table.verticalKey,
      table.version
    ),
    unique('vertical_versions_key_id_unique').on(
      table.verticalKey,
      table.id
    ),
    check(
      'vertical_versions_numbers_check',
      sql`${table.version} > 0 and ${table.schemaVersion} > 0`
    ),
    check(
      'vertical_versions_status_check',
      sql`${table.status} in ('draft', 'published', 'superseded')`
    ),
    check(
      'vertical_versions_hash_check',
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      'vertical_versions_published_state_check',
      sql`(${table.status} in ('published', 'superseded')) = (${table.publishedAt} is not null)`
    ),
    index('vertical_versions_catalog_status_idx').on(
      table.verticalKey,
      table.status,
      table.version
    ),
  ]
);

export const partnerProfiles = appSchema.table('partner_profiles', {
  organizationId: uuid('organization_id')
    .primaryKey()
    .references(() => organizations.id, { onDelete: 'restrict' }),
  legalName: varchar('legal_name', { length: 200 }),
  supportEmail: varchar('support_email', { length: 320 }),
  billingEmail: varchar('billing_email', { length: 320 }),
  ...auditColumns(),
});

export const distributorProfiles = appSchema.table(
  'distributor_profiles',
  {
    organizationId: uuid('organization_id')
      .primaryKey()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    verticalKey: varchar('vertical_key', { length: 64 })
      .notNull()
      .references(() => verticalCatalog.key, { onDelete: 'restrict' }),
    verticalVersionId: uuid('vertical_version_id').notNull(),
    legacyVerticalLabel: varchar('legacy_vertical_label', { length: 100 }),
    contactEmail: varchar('contact_email', { length: 320 }),
    contactPhone: varchar('contact_phone', { length: 32 }),
    websiteUrl: text('website_url'),
    brandColor: varchar('brand_color', { length: 7 }),
    ...auditColumns(),
  },
  (table) => [
    foreignKey({
      name: 'distributor_profiles_vertical_version_fk',
      columns: [table.verticalKey, table.verticalVersionId],
      foreignColumns: [verticalVersions.verticalKey, verticalVersions.id],
    }).onDelete('restrict'),
    index('distributor_profiles_vertical_idx').on(
      table.verticalKey,
      table.verticalVersionId
    ),
  ]
);

export const organizationRelationships = appSchema.table(
  'organization_relationships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    type: organizationRelationshipTypeEnum('type').notNull().default('governs'),
    parentOrganizationId: uuid('parent_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    childOrganizationId: uuid('child_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 32 }).notNull().default('scheduled'),
    validFrom: timestamp('valid_from', { withTimezone: true }).notNull(),
    validUntil: timestamp('valid_until', { withTimezone: true }),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    ...auditColumns(),
  },
  (table) => [
    check(
      'organization_relationships_status_check',
      sql`${table.status} in ('scheduled', 'active', 'ended', 'cancelled')`
    ),
    check(
      'organization_relationships_distinct_organizations_check',
      sql`${table.parentOrganizationId} <> ${table.childOrganizationId}`
    ),
    check(
      'organization_relationships_valid_period_check',
      sql`${table.validUntil} is null or ${table.validUntil} > ${table.validFrom}`
    ),
    check(
      'organization_relationships_ended_state_check',
      sql`(${table.status} = 'ended') = (${table.endedAt} is not null)`
    ),
    check(
      'organization_relationships_ended_period_check',
      sql`${table.status} <> 'ended' or (${table.validUntil} is not null and ${table.endedAt} = ${table.validUntil})`
    ),
    index('organization_relationships_child_lookup_idx').on(
      table.childOrganizationId,
      table.type,
      table.status,
      table.validFrom,
      table.validUntil
    ),
    index('organization_relationships_parent_lookup_idx').on(
      table.parentOrganizationId,
      table.type,
      table.status,
      table.validFrom,
      table.validUntil
    ),
  ]
);

export const distributorTransfers = appSchema.table(
  'distributor_transfers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    sourcePartnerOrganizationId: uuid('source_partner_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    targetPartnerOrganizationId: uuid('target_partner_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    sourceRelationshipId: uuid('source_relationship_id')
      .notNull()
      .references(() => organizationRelationships.id, { onDelete: 'restrict' }),
    completedRelationshipId: uuid('completed_relationship_id').references(
      () => organizationRelationships.id,
      { onDelete: 'restrict' }
    ),
    status: varchar('status', { length: 32 })
      .$type<DistributorTransferStatus>()
      .notNull()
      .default('requested'),
    requestedByUserId: uuid('requested_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    requestedAt: timestamp('requested_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    scheduledFor: timestamp('scheduled_for', { withTimezone: true }),
    executionStartedAt: timestamp('execution_started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    failedAt: timestamp('failed_at', { withTimezone: true }),
    failureCode: varchar('failure_code', { length: 100 }),
    reconciliationStatus: varchar('reconciliation_status', { length: 24 })
      .$type<TransferReconciliationStatus>()
      .notNull()
      .default('not_started'),
    providerWritesBlocked: boolean('provider_writes_blocked')
      .notNull()
      .default(false),
    snapshotFrozenAt: timestamp('snapshot_frozen_at', { withTimezone: true }),
    reconciledAt: timestamp('reconciled_at', { withTimezone: true }),
    reason: text('reason'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ...auditColumns(),
  },
  (table) => [
    check(
      'distributor_transfers_status_check',
      sql`${table.status} in ('requested', 'source_approved', 'target_approved', 'scheduled', 'executing', 'completed', 'cancelled', 'failed')`
    ),
    check(
      'distributor_transfers_distinct_partners_check',
      sql`${table.sourcePartnerOrganizationId} <> ${table.targetPartnerOrganizationId}`
    ),
    check(
      'distributor_transfers_completed_shape_check',
      sql`(${table.status} = 'completed') = (${table.completedAt} is not null and ${table.completedRelationshipId} is not null)`
    ),
    check(
      'distributor_transfers_cancelled_shape_check',
      sql`(${table.status} = 'cancelled') = (${table.cancelledAt} is not null)`
    ),
    check(
      'distributor_transfers_failed_shape_check',
      sql`(${table.status} = 'failed') = (${table.failedAt} is not null and ${table.failureCode} is not null)`
    ),
    check(
      'distributor_transfers_reconciliation_status_check',
      sql`${table.reconciliationStatus} in ('not_started', 'pending', 'resolved', 'action_required', 'failed')`
    ),
    check(
      'distributor_transfers_reconciliation_shape_check',
      sql`(${table.reconciliationStatus} = 'resolved') = (${table.reconciledAt} is not null)`
    ),
    uniqueIndex('distributor_transfers_open_distributor_unique')
      .on(table.distributorOrganizationId)
      .where(sql`${table.status} not in ('completed', 'cancelled')`),
    index('distributor_transfers_source_status_idx').on(
      table.sourcePartnerOrganizationId,
      table.status,
      table.requestedAt
    ),
    index('distributor_transfers_target_status_idx').on(
      table.targetPartnerOrganizationId,
      table.status,
      table.requestedAt
    ),
  ]
);

export const transferStatusEvents = appSchema.table(
  'transfer_status_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    transferId: uuid('transfer_id')
      .notNull()
      .references(() => distributorTransfers.id, { onDelete: 'restrict' }),
    fromStatus: varchar('from_status', { length: 32 }).$type<DistributorTransferStatus>(),
    toStatus: varchar('to_status', { length: 32 })
      .$type<DistributorTransferStatus>()
      .notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    reason: text('reason'),
    errorCode: varchar('error_code', { length: 100 }),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'transfer_status_events_from_status_check',
      sql`${table.fromStatus} is null or ${table.fromStatus} in ('requested', 'source_approved', 'target_approved', 'scheduled', 'executing', 'completed', 'cancelled', 'failed')`
    ),
    check(
      'transfer_status_events_to_status_check',
      sql`${table.toStatus} in ('requested', 'source_approved', 'target_approved', 'scheduled', 'executing', 'completed', 'cancelled', 'failed')`
    ),
    index('transfer_status_events_transfer_occurred_idx').on(
      table.transferId,
      table.occurredAt
    ),
  ]
);

export const transferApprovals = appSchema.table(
  'transfer_approvals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    transferId: uuid('transfer_id')
      .notNull()
      .references(() => distributorTransfers.id, { onDelete: 'restrict' }),
    side: varchar('side', { length: 16 }).$type<TransferApprovalSide>().notNull(),
    decision: varchar('decision', { length: 16 })
      .$type<TransferApprovalDecision>()
      .notNull(),
    decidedByUserId: uuid('decided_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    decidedAt: timestamp('decided_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    reason: text('reason'),
  },
  (table) => [
    check(
      'transfer_approvals_side_check',
      sql`${table.side} in ('source', 'target', 'platform')`
    ),
    check(
      'transfer_approvals_decision_check',
      sql`${table.decision} in ('approved', 'rejected', 'overridden')`
    ),
    unique('transfer_approvals_transfer_side_unique').on(table.transferId, table.side),
  ]
);

export const transferPreflightChecks = appSchema.table(
  'transfer_preflight_checks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    transferId: uuid('transfer_id')
      .notNull()
      .references(() => distributorTransfers.id, { onDelete: 'restrict' }),
    checkKey: varchar('check_key', { length: 100 }).notNull(),
    status: varchar('status', { length: 16 })
      .$type<TransferPreflightStatus>()
      .notNull(),
    blocking: boolean('blocking').notNull().default(true),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    checkedAt: timestamp('checked_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'transfer_preflight_checks_key_check',
      sql`${table.checkKey} ~ '^[a-z][a-z0-9_]*$'`
    ),
    check(
      'transfer_preflight_checks_status_check',
      sql`${table.status} in ('passed', 'blocked', 'warning')`
    ),
    unique('transfer_preflight_checks_transfer_key_unique').on(
      table.transferId,
      table.checkKey
    ),
  ]
);

export const transferHistoryPolicies = appSchema.table(
  'transfer_history_policies',
  {
    transferId: uuid('transfer_id')
      .primaryKey()
      .references(() => distributorTransfers.id, { onDelete: 'restrict' }),
    sourceRetainsHistoricalAccess: boolean('source_retains_historical_access')
      .notNull()
      .default(true),
    targetReceivesFullHistory: boolean('target_receives_full_history')
      .notNull()
      .default(false),
    effectiveAt: timestamp('effective_at', { withTimezone: true }),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    ...auditColumns(),
  }
);

export const transferExecutionSnapshots = appSchema.table(
  'transfer_execution_snapshots',
  {
    transferId: uuid('transfer_id')
      .primaryKey()
      .references(() => distributorTransfers.id, { onDelete: 'restrict' }),
    sourceRelationshipId: uuid('source_relationship_id')
      .notNull()
      .references(() => organizationRelationships.id, {
        onDelete: 'restrict',
      }),
    snapshotHash: varchar('snapshot_hash', { length: 64 }).notNull(),
    snapshot: jsonb('snapshot')
      .$type<Record<string, unknown>>()
      .notNull(),
    frozenAt: timestamp('frozen_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    frozenByUserId: uuid('frozen_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
  },
  (table) => [
    check(
      'transfer_execution_snapshots_hash_check',
      sql`${table.snapshotHash} ~ '^[0-9a-f]{64}$'`
    ),
  ]
);

export const transferReconciliationItems = appSchema.table(
  'transfer_reconciliation_items',
  {
    transferId: uuid('transfer_id')
      .notNull()
      .references(() => distributorTransfers.id, { onDelete: 'restrict' }),
    component: varchar('component', { length: 48 })
      .$type<TransferReconciliationComponent>()
      .notNull(),
    status: varchar('status', { length: 24 })
      .$type<Exclude<TransferReconciliationStatus, 'not_started'>>()
      .notNull()
      .default('pending'),
    blocksProviderWrites: boolean('blocks_provider_writes')
      .notNull()
      .default(false),
    attemptCount: integer('attempt_count').notNull().default(0),
    details: jsonb('details')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    lastErrorCode: varchar('last_error_code', { length: 100 }),
    checkedAt: timestamp('checked_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (table) => [
    primaryKey({
      name: 'transfer_reconciliation_items_pk',
      columns: [table.transferId, table.component],
    }),
    check(
      'transfer_reconciliation_items_component_check',
      sql`${table.component} in ('entitlements', 'mappings', 'marketer_relationships', 'webhooks', 'provider_credentials', 'published_configuration', 'jobs', 'launch_state')`
    ),
    check(
      'transfer_reconciliation_items_status_check',
      sql`${table.status} in ('pending', 'resolved', 'action_required', 'failed')`
    ),
    check(
      'transfer_reconciliation_items_attempts_check',
      sql`${table.attemptCount} >= 0`
    ),
    check(
      'transfer_reconciliation_items_resolution_check',
      sql`(${table.status} = 'resolved') = (${table.resolvedAt} is not null)`
    ),
    index('transfer_reconciliation_items_status_idx').on(
      table.status,
      table.checkedAt
    ),
  ]
);

export const organizationsRelations = relations(organizations, ({ many, one }) => ({
  partnerProfile: one(partnerProfiles),
  distributorProfile: one(distributorProfiles),
  governedOrganizations: many(organizationRelationships, {
    relationName: 'governance_parent',
  }),
  governingOrganizations: many(organizationRelationships, {
    relationName: 'governance_child',
  }),
}));

export const partnerProfilesRelations = relations(partnerProfiles, ({ one }) => ({
  organization: one(organizations, {
    fields: [partnerProfiles.organizationId],
    references: [organizations.id],
  }),
}));

export const distributorProfilesRelations = relations(
  distributorProfiles,
  ({ one }) => ({
    organization: one(organizations, {
      fields: [distributorProfiles.organizationId],
      references: [organizations.id],
    }),
    vertical: one(verticalCatalog, {
      fields: [distributorProfiles.verticalKey],
      references: [verticalCatalog.key],
    }),
    verticalVersion: one(verticalVersions, {
      fields: [distributorProfiles.verticalVersionId],
      references: [verticalVersions.id],
    }),
  })
);

export const verticalCatalogRelations = relations(
  verticalCatalog,
  ({ many, one }) => ({
    versions: many(verticalVersions),
    currentPublishedVersion: one(verticalVersions, {
      fields: [verticalCatalog.currentPublishedVersionId],
      references: [verticalVersions.id],
    }),
    distributorProfiles: many(distributorProfiles),
  })
);

export const verticalVersionsRelations = relations(
  verticalVersions,
  ({ one, many }) => ({
    catalog: one(verticalCatalog, {
      fields: [verticalVersions.verticalKey],
      references: [verticalCatalog.key],
    }),
    distributorProfiles: many(distributorProfiles),
  })
);

export const organizationRelationshipsRelations = relations(
  organizationRelationships,
  ({ one }) => ({
    parentOrganization: one(organizations, {
      relationName: 'governance_parent',
      fields: [organizationRelationships.parentOrganizationId],
      references: [organizations.id],
    }),
    childOrganization: one(organizations, {
      relationName: 'governance_child',
      fields: [organizationRelationships.childOrganizationId],
      references: [organizations.id],
    }),
  })
);

export type OrganizationRow = typeof organizations.$inferSelect;
export type NewOrganizationRow = typeof organizations.$inferInsert;
export type OrganizationRelationshipRow =
  typeof organizationRelationships.$inferSelect;
export type NewOrganizationRelationshipRow =
  typeof organizationRelationships.$inferInsert;
