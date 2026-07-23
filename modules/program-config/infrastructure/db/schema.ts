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
  EffectiveEntitlementStatus,
  EntitlementGrantStatus,
  EntitlementSourceKind,
  EntitlementTransferBehavior,
} from '../../domain/entitlement';

type EntitlementConstraints = Record<string, unknown>;

export const featureCatalog = appSchema.table(
  'feature_catalog',
  {
    key: varchar('key', { length: 120 }).primaryKey(),
    name: varchar('name', { length: 160 }).notNull(),
    category: varchar('category', { length: 80 }).notNull(),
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
      'feature_catalog_schema_version_check',
      sql`${table.configurationSchemaVersion} > 0`
    ),
    index('feature_catalog_category_idx').on(
      table.category,
      table.availability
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
