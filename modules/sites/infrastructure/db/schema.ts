import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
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
import { appSchema } from '@/platform/db/schemas';
import type {
  PublishedSiteBundle,
} from '../../domain/compiler';
import type {
  SiteDocument,
  SitePublicationStatus,
  SiteStatus,
  SiteType,
} from '../../domain/site-document';
import type { SiteThumbnailStatus } from '../../domain/thumbnail';

type JsonObject = Record<string, unknown>;

export const sites = appSchema.table(
  'sites',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerOrganizationId: uuid('owner_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    siteType: varchar('site_type', { length: 24 })
      .$type<SiteType>()
      .notNull(),
    status: varchar('status', { length: 24 })
      .$type<SiteStatus>()
      .notNull()
      .default('draft'),
    publicationStatus: varchar('publication_status', { length: 24 })
      .$type<SitePublicationStatus>()
      .notNull()
      .default('unpublished'),
    capabilityProfileKey: varchar('capability_profile_key', {
      length: 120,
    }).notNull(),
    capabilityProfileVersion: integer(
      'capability_profile_version'
    ).notNull(),
    presetKey: varchar('preset_key', { length: 120 }),
    presetVersion: integer('preset_version'),
    publishedVersionId: uuid('published_version_id').references(
      (): AnyPgColumn => siteVersions.id,
      { onDelete: 'restrict' }
    ),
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
    suspendedAt: timestamp('suspended_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
  },
  (table) => [
    unique('sites_owner_type_unique').on(
      table.ownerOrganizationId,
      table.siteType
    ),
    check(
      'sites_type_check',
      sql`${table.siteType} in ('agency', 'distributor')`
    ),
    check(
      'sites_status_check',
      sql`${table.status} in ('draft', 'active', 'suspended', 'archived')`
    ),
    check(
      'sites_publication_status_check',
      sql`${table.publicationStatus} in ('unpublished', 'published', 'changes_pending', 'in_review', 'approved', 'publish_failed')`
    ),
    check(
      'sites_profile_version_check',
      sql`${table.capabilityProfileVersion} > 0`
    ),
    check(
      'sites_preset_shape_check',
      sql`(${table.presetKey} is null) = (${table.presetVersion} is null)`
    ),
    check(
      'sites_lifecycle_timestamps_check',
      sql`(${table.status} = 'suspended') = (${table.suspendedAt} is not null)
          and (${table.status} = 'archived') = (${table.archivedAt} is not null)`
    ),
    check(
      'sites_published_shape_check',
      sql`(${table.publicationStatus} not in ('published', 'changes_pending')
            or ${table.publishedVersionId} is not null)
          and (${table.publicationStatus} <> 'unpublished'
            or ${table.publishedVersionId} is null)`
    ),
    index('sites_owner_status_idx').on(
      table.ownerOrganizationId,
      table.status,
      table.updatedAt
    ),
  ]
);

export const siteDrafts = appSchema.table(
  'site_drafts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'restrict' }),
    revision: integer('revision').notNull(),
    schemaVersion: integer('schema_version').notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    document: jsonb('document').$type<SiteDocument>().notNull(),
    basedOnPublishedVersionId: uuid(
      'based_on_published_version_id'
    ).references((): AnyPgColumn => siteVersions.id, { onDelete: 'restrict' }),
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
    unique('site_drafts_site_unique').on(table.siteId),
    check(
      'site_drafts_revision_check',
      sql`${table.revision} > 0 and ${table.schemaVersion} > 0`
    ),
    check(
      'site_drafts_hash_check',
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
    index('site_drafts_updated_idx').on(table.updatedAt, table.siteId),
  ]
);

export const siteVersions = appSchema.table(
  'site_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'restrict' }),
    versionNumber: integer('version_number').notNull(),
    sourceDraftId: uuid('source_draft_id')
      .notNull()
      .references(() => siteDrafts.id, { onDelete: 'restrict' }),
    sourceDraftRevision: integer('source_draft_revision').notNull(),
    schemaVersion: integer('schema_version').notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    bundle: jsonb('bundle').$type<PublishedSiteBundle>().notNull(),
    publishReason: text('publish_reason'),
    rollbackOfVersionId: uuid('rollback_of_version_id').references(
      (): AnyPgColumn => siteVersions.id,
      { onDelete: 'restrict' }
    ),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    publishedAt: timestamp('published_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('site_versions_site_number_unique').on(
      table.siteId,
      table.versionNumber
    ),
    check(
      'site_versions_number_check',
      sql`${table.versionNumber} > 0
          and ${table.sourceDraftRevision} > 0
          and ${table.schemaVersion} > 0`
    ),
    check(
      'site_versions_hash_check',
      sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
    index('site_versions_site_time_idx').on(
      table.siteId,
      table.publishedAt
    ),
    index('site_versions_site_hash_idx').on(table.siteId, table.contentHash),
  ]
);

export const siteVersionThumbnails = appSchema.table(
  'site_version_thumbnails',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'restrict' }),
    versionId: uuid('version_id')
      .notNull()
      .references(() => siteVersions.id, { onDelete: 'restrict' }),
    ownerOrganizationId: uuid('owner_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 24 })
      .$type<SiteThumbnailStatus>()
      .notNull()
      .default('pending'),
    storageBucket: varchar('storage_bucket', { length: 120 }),
    objectKey: text('object_key'),
    mimeType: varchar('mime_type', { length: 160 }),
    byteSize: integer('byte_size'),
    width: integer('width'),
    height: integer('height'),
    checksum: varchar('checksum', { length: 64 }),
    capturedAt: timestamp('captured_at', { withTimezone: true }),
    lastErrorCode: varchar('last_error_code', { length: 100 }),
    lastErrorDetail: varchar('last_error_detail', { length: 500 }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('site_version_thumbnails_version_unique').on(table.versionId),
    unique('site_version_thumbnails_storage_object_unique').on(
      table.storageBucket,
      table.objectKey
    ),
    check(
      'site_version_thumbnails_status_check',
      sql`${table.status} in ('pending', 'ready', 'failed')`
    ),
    check(
      'site_version_thumbnails_ready_shape_check',
      sql`(${table.status} = 'ready') = (
        ${table.storageBucket} is not null
        and ${table.objectKey} is not null
        and ${table.mimeType} is not null
        and ${table.byteSize} is not null
        and ${table.width} is not null
        and ${table.height} is not null
        and ${table.checksum} is not null
        and ${table.capturedAt} is not null
      )`
    ),
    check(
      'site_version_thumbnails_dimensions_check',
      sql`(${table.byteSize} is null or ${table.byteSize} > 0)
        and (${table.width} is null or ${table.width} > 0)
        and (${table.height} is null or ${table.height} > 0)`
    ),
    check(
      'site_version_thumbnails_checksum_check',
      sql`${table.checksum} is null or ${table.checksum} ~ '^[0-9a-f]{64}$'`
    ),
    index('site_version_thumbnails_site_status_idx').on(
      table.siteId,
      table.status,
      table.updatedAt
    ),
  ]
);

export const siteAssets = appSchema.table(
  'site_assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'restrict' }),
    ownerOrganizationId: uuid('owner_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    kind: varchar('kind', { length: 24 }).notNull(),
    storageBucket: varchar('storage_bucket', { length: 120 }).notNull(),
    objectKey: text('object_key').notNull(),
    objectVersion: varchar('object_version', { length: 240 }),
    mimeType: varchar('mime_type', { length: 160 }).notNull(),
    byteSize: integer('byte_size').notNull(),
    width: integer('width'),
    height: integer('height'),
    checksum: varchar('checksum', { length: 64 }).notNull(),
    status: varchar('status', { length: 24 })
      .notNull()
      .default('processing'),
    scanStatus: varchar('scan_status', { length: 24 })
      .notNull()
      .default('pending'),
    rejectionReason: varchar('rejection_reason', { length: 240 }),
    derivatives: jsonb('derivatives').$type<JsonObject>().notNull().default({}),
    metadata: jsonb('metadata').$type<JsonObject>().notNull().default({}),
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
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    unique('site_assets_storage_object_unique').on(
      table.storageBucket,
      table.objectKey,
      table.objectVersion
    ),
    check(
      'site_assets_kind_check',
      sql`${table.kind} in ('image', 'logo', 'icon', 'video', 'document')`
    ),
    check(
      'site_assets_status_check',
      sql`${table.status} in ('processing', 'ready', 'rejected', 'deleted')`
    ),
    check(
      'site_assets_scan_status_check',
      sql`${table.scanStatus} in ('pending', 'clean', 'infected', 'failed')`
    ),
    check(
      'site_assets_size_check',
      sql`${table.byteSize} > 0
          and (${table.width} is null or ${table.width} > 0)
          and (${table.height} is null or ${table.height} > 0)`
    ),
    check(
      'site_assets_checksum_check',
      sql`${table.checksum} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      'site_assets_deleted_state_check',
      sql`(${table.status} = 'deleted') = (${table.deletedAt} is not null)`
    ),
    index('site_assets_site_status_idx').on(
      table.siteId,
      table.status,
      table.createdAt
    ),
  ]
);

export const siteContentEntries = appSchema.table(
  'site_content_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'restrict' }),
    entryType: varchar('entry_type', { length: 40 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    currentVersionId: uuid('current_version_id').references(
      (): AnyPgColumn => siteContentEntryVersions.id,
      { onDelete: 'restrict' }
    ),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'site_content_entries_type_check',
      sql`${table.entryType} in ('contact_profile', 'social_links', 'benefit', 'testimonial', 'faq', 'media', 'legal_document', 'cta_destination', 'distributor_profile')`
    ),
    index('site_content_entries_site_type_idx').on(
      table.siteId,
      table.entryType,
      table.archivedAt
    ),
  ]
);

export const siteContentEntryVersions = appSchema.table(
  'site_content_entry_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => siteContentEntries.id, { onDelete: 'restrict' }),
    versionNumber: integer('version_number').notNull(),
    schemaVersion: integer('schema_version').notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    value: jsonb('value').$type<unknown>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    unique('site_content_entry_versions_entry_number_unique').on(
      table.entryId,
      table.versionNumber
    ),
    check(
      'site_content_entry_versions_shape_check',
      sql`${table.versionNumber} > 0
          and ${table.schemaVersion} > 0
          and ${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
  ]
);

export const governedSitePackages = appSchema.table(
  'governed_site_packages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerAgencyOrganizationId: uuid('owner_agency_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 160 }).notNull(),
    status: varchar('status', { length: 24 })
      .notNull()
      .default('active'),
    currentVersionId: uuid('current_version_id').references(
      (): AnyPgColumn => governedSitePackageVersions.id,
      { onDelete: 'restrict' }
    ),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'governed_site_packages_status_check',
      sql`${table.status} in ('active', 'archived')`
    ),
    check(
      'governed_site_packages_archived_shape_check',
      sql`(${table.status} = 'archived') = (${table.archivedAt} is not null)`
    ),
    index('governed_site_packages_agency_status_idx').on(
      table.ownerAgencyOrganizationId,
      table.status
    ),
  ]
);

export const governedSitePackageDrafts = appSchema.table(
  'governed_site_package_drafts',
  {
    packageId: uuid('package_id')
      .primaryKey()
      .references(() => governedSitePackages.id, { onDelete: 'restrict' }),
    revision: integer('revision').notNull(),
    schemaVersion: integer('schema_version').notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    value: jsonb('value').$type<JsonObject>().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedByUserId: uuid('updated_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    check(
      'governed_site_package_drafts_shape_check',
      sql`${table.revision} > 0
          and ${table.schemaVersion} > 0
          and ${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
  ]
);

export const governedSitePackageVersions = appSchema.table(
  'governed_site_package_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    packageId: uuid('package_id')
      .notNull()
      .references(() => governedSitePackages.id, { onDelete: 'restrict' }),
    versionNumber: integer('version_number').notNull(),
    sourceDraftRevision: integer('source_draft_revision').notNull(),
    schemaVersion: integer('schema_version').notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    value: jsonb('value').$type<JsonObject>().notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    publishedByUserId: uuid('published_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    unique('governed_site_package_versions_package_number_unique').on(
      table.packageId,
      table.versionNumber
    ),
    check(
      'governed_site_package_versions_shape_check',
      sql`${table.versionNumber} > 0
          and ${table.sourceDraftRevision} > 0
          and ${table.schemaVersion} > 0
          and ${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
  ]
);

export const siteReferenceUsages = appSchema.table(
  'site_reference_usages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'restrict' }),
    draftId: uuid('draft_id').references(() => siteDrafts.id, {
      onDelete: 'restrict',
    }),
    versionId: uuid('version_id').references(() => siteVersions.id, {
      onDelete: 'restrict',
    }),
    referenceType: varchar('reference_type', { length: 40 }).notNull(),
    assetId: uuid('asset_id').references(() => siteAssets.id, {
      onDelete: 'restrict',
    }),
    contentEntryVersionId: uuid('content_entry_version_id').references(
      () => siteContentEntryVersions.id,
      { onDelete: 'restrict' }
    ),
    governedPackageVersionId: uuid('governed_package_version_id').references(
      () => governedSitePackageVersions.id,
      { onDelete: 'restrict' }
    ),
    bindingType: varchar('binding_type', { length: 40 }),
    bindingReferenceId: uuid('binding_reference_id'),
    pageId: uuid('page_id'),
    sectionId: uuid('section_id'),
    fieldPath: text('field_path').notNull(),
    behavior: varchar('behavior', { length: 16 }),
  },
  (table) => [
    check(
      'site_reference_usages_owner_check',
      sql`num_nonnulls(${table.draftId}, ${table.versionId}) = 1`
    ),
    check(
      'site_reference_usages_target_check',
      sql`num_nonnulls(
            ${table.assetId},
            ${table.contentEntryVersionId},
            ${table.governedPackageVersionId},
            ${table.bindingReferenceId}
          ) = 1`
    ),
    check(
      'site_reference_usages_type_check',
      sql`${table.referenceType} in ('asset', 'content_entry', 'governed_package', 'binding')`
    ),
    check(
      'site_reference_usages_behavior_check',
      sql`${table.behavior} is null or ${table.behavior} in ('snapshot', 'dynamic')`
    ),
    index('site_reference_usages_draft_idx').on(
      table.draftId,
      table.referenceType
    ),
    index('site_reference_usages_version_idx').on(
      table.versionId,
      table.referenceType
    ),
    index('site_reference_usages_asset_idx').on(table.assetId),
    index('site_reference_usages_content_idx').on(
      table.contentEntryVersionId
    ),
    index('site_reference_usages_package_idx').on(
      table.governedPackageVersionId
    ),
  ]
);

export const sitePublishingPolicies = appSchema.table(
  'site_publishing_policies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    versionNumber: integer('version_number').notNull(),
    mode: varchar('mode', { length: 24 }).notNull(),
    requireApprovalFor: jsonb('require_approval_for')
      .$type<string[]>()
      .notNull()
      .default([]),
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
    unique('site_publishing_policies_org_version_unique').on(
      table.organizationId,
      table.versionNumber
    ),
    check(
      'site_publishing_policies_mode_check',
      sql`${table.mode} in ('direct', 'agency_approval')`
    ),
    check(
      'site_publishing_policies_validity_check',
      sql`${table.versionNumber} > 0
          and (${table.validUntil} is null or ${table.validUntil} > ${table.validFrom})`
    ),
    index('site_publishing_policies_resolution_idx').on(
      table.organizationId,
      table.validFrom,
      table.validUntil
    ),
  ]
);

export const siteModerationSubmissions = appSchema.table(
  'site_moderation_submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'restrict' }),
    sourceDraftId: uuid('source_draft_id')
      .notNull()
      .references(() => siteDrafts.id, { onDelete: 'restrict' }),
    sourceDraftRevision: integer('source_draft_revision').notNull(),
    policyId: uuid('policy_id')
      .notNull()
      .references(() => sitePublishingPolicies.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 24 })
      .notNull()
      .default('pending'),
    schemaVersion: integer('schema_version').notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    snapshot: jsonb('snapshot').$type<SiteDocument>().notNull(),
    approvedBundle: jsonb('approved_bundle').$type<PublishedSiteBundle>(),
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
    unique('site_moderation_submissions_revision_unique').on(
      table.siteId,
      table.sourceDraftRevision,
      table.contentHash
    ),
    check(
      'site_moderation_submissions_status_check',
      sql`${table.status} in ('pending', 'changes_requested', 'approved', 'cancelled', 'superseded')`
    ),
    check(
      'site_moderation_submissions_shape_check',
      sql`${table.sourceDraftRevision} > 0
          and ${table.schemaVersion} > 0
          and ${table.contentHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      'site_moderation_submissions_decision_check',
      sql`(${table.status} in ('changes_requested', 'approved')) =
          (${table.decidedAt} is not null and ${table.decidedByUserId} is not null)`
    ),
    index('site_moderation_submissions_site_status_idx').on(
      table.siteId,
      table.status,
      table.submittedAt
    ),
  ]
);

export const siteModerationEvents = appSchema.table(
  'site_moderation_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    submissionId: uuid('submission_id')
      .notNull()
      .references(() => siteModerationSubmissions.id, {
        onDelete: 'restrict',
      }),
    fromStatus: varchar('from_status', { length: 24 }),
    toStatus: varchar('to_status', { length: 24 }).notNull(),
    reason: text('reason'),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('site_moderation_events_submission_idx').on(
      table.submissionId,
      table.occurredAt
    ),
  ]
);

export const sitePreviewGrants = appSchema.table(
  'site_preview_grants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'restrict' }),
    draftId: uuid('draft_id')
      .notNull()
      .references(() => siteDrafts.id, { onDelete: 'restrict' }),
    draftRevision: integer('draft_revision').notNull(),
    schemaVersion: integer('schema_version').notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    snapshot: jsonb('snapshot').$type<SiteDocument>().notNull(),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    unique('site_preview_grants_token_hash_unique').on(table.tokenHash),
    check(
      'site_preview_grants_shape_check',
      sql`${table.draftRevision} > 0
          and ${table.schemaVersion} > 0
          and ${table.contentHash} ~ '^[0-9a-f]{64}$'
          and ${table.tokenHash} ~ '^[0-9a-f]{64}$'
          and ${table.expiresAt} > ${table.createdAt}`
    ),
    index('site_preview_grants_site_expiry_idx').on(
      table.siteId,
      table.expiresAt
    ),
  ]
);

export const routeClaims = appSchema.table(
  'route_claims',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'restrict' }),
    claimType: varchar('claim_type', { length: 24 }).notNull(),
    normalizedPath: varchar('normalized_path', { length: 240 }).notNull(),
    isPrimary: boolean('is_primary').notNull().default(false),
    redirectToClaimId: uuid('redirect_to_claim_id').references(
      (): AnyPgColumn => routeClaims.id,
      { onDelete: 'restrict' }
    ),
    claimedAt: timestamp('claimed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    claimedByUserId: uuid('claimed_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    releasedAt: timestamp('released_at', { withTimezone: true }),
    cooldownUntil: timestamp('cooldown_until', { withTimezone: true }),
  },
  (table) => [
    unique('route_claims_path_unique').on(table.normalizedPath),
    uniqueIndex('route_claims_site_primary_unique')
      .on(table.siteId)
      .where(sql`${table.isPrimary} = true and ${table.releasedAt} is null`),
    check(
      'route_claims_type_check',
      sql`${table.claimType} in ('primary', 'alias', 'reserved', 'tombstone')`
    ),
    check(
      'route_claims_path_check',
      sql`${table.normalizedPath} ~ '^/[a-z0-9]+(?:-[a-z0-9]+)*(?:/[a-z0-9]+(?:-[a-z0-9]+)*)*$'`
    ),
    check(
      'route_claims_redirect_shape_check',
      sql`(${table.claimType} = 'alias') = (${table.redirectToClaimId} is not null)`
    ),
    check(
      'route_claims_release_shape_check',
      sql`${table.releasedAt} is null or ${table.cooldownUntil} >= ${table.releasedAt}`
    ),
    index('route_claims_site_type_idx').on(
      table.siteId,
      table.claimType,
      table.releasedAt
    ),
  ]
);

export const routeClaimEvents = appSchema.table(
  'route_claim_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    routeClaimId: uuid('route_claim_id')
      .notNull()
      .references(() => routeClaims.id, { onDelete: 'restrict' }),
    eventType: varchar('event_type', { length: 32 }).notNull(),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    metadata: jsonb('metadata').$type<JsonObject>().notNull().default({}),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('route_claim_events_claim_idx').on(
      table.routeClaimId,
      table.occurredAt
    ),
  ]
);

export const customDomains = appSchema.table(
  'custom_domains',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'restrict' }),
    ownerOrganizationId: uuid('owner_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    hostname: varchar('hostname', { length: 253 }).notNull(),
    status: varchar('status', { length: 32 })
      .notNull()
      .default('reserved'),
    verificationStatus: varchar('verification_status', { length: 24 })
      .notNull()
      .default('pending'),
    tlsStatus: varchar('tls_status', { length: 24 })
      .notNull()
      .default('pending'),
    isPrimary: boolean('is_primary').notNull().default(false),
    providerName: varchar('provider_name', { length: 80 }).notNull(),
    providerDomainId: varchar('provider_domain_id', { length: 240 }),
    providerState: jsonb('provider_state').$type<JsonObject>().notNull().default({}),
    dnsInstructions: jsonb('dns_instructions')
      .$type<JsonObject[]>()
      .notNull()
      .default([]),
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
    activatedAt: timestamp('activated_at', { withTimezone: true }),
    disabledAt: timestamp('disabled_at', { withTimezone: true }),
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
    unique('custom_domains_hostname_unique').on(table.hostname),
    uniqueIndex('custom_domains_site_primary_unique')
      .on(table.siteId)
      .where(sql`${table.isPrimary} = true and ${table.status} = 'active'`),
    check(
      'custom_domains_status_check',
      sql`${table.status} in ('reserved', 'registering', 'awaiting_dns', 'verifying', 'certificate_pending', 'active', 'needs_attention', 'disabled', 'removing', 'removed')`
    ),
    check(
      'custom_domains_verification_check',
      sql`${table.verificationStatus} in ('pending', 'verified', 'failed')`
    ),
    check(
      'custom_domains_tls_check',
      sql`${table.tlsStatus} in ('pending', 'provisioning', 'active', 'failed')`
    ),
    check(
      'custom_domains_hostname_check',
      sql`${table.hostname} = lower(${table.hostname})
          and ${table.hostname} !~ '[:/\\\\@]'
          and length(${table.hostname}) between 3 and 253`
    ),
    check(
      'custom_domains_active_shape_check',
      sql`(${table.status} = 'active') =
          (${table.activatedAt} is not null
           and ${table.verificationStatus} = 'verified'
           and ${table.tlsStatus} = 'active')`
    ),
    check(
      'custom_domains_disabled_shape_check',
      sql`(${table.status} in ('disabled', 'removed')) = (${table.disabledAt} is not null)`
    ),
    index('custom_domains_site_status_idx').on(
      table.siteId,
      table.status,
      table.updatedAt
    ),
  ]
);

export const domainEvents = appSchema.table(
  'domain_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    domainId: uuid('domain_id')
      .notNull()
      .references(() => customDomains.id, { onDelete: 'restrict' }),
    eventType: varchar('event_type', { length: 40 }).notNull(),
    actorType: varchar('actor_type', { length: 16 }).notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    metadata: jsonb('metadata').$type<JsonObject>().notNull().default({}),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'domain_events_actor_check',
      sql`${table.actorType} in ('user', 'system', 'provider')
          and ((${table.actorType} = 'user') = (${table.actorUserId} is not null))`
    ),
    index('domain_events_domain_idx').on(
      table.domainId,
      table.occurredAt
    ),
  ]
);
