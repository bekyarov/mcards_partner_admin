import { relations, sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  primaryKey,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from '@/lib/db/schema/auth';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import { auditColumns } from '@/platform/db/columns';
import { appSchema } from '@/platform/db/schemas';
import type { AccessScopeType } from '../../domain/access';
import type {
  InvitationBatchSource,
  InvitationBatchStatus,
  InvitationRowDecision,
  InvitationRowPreflightStatus,
  InvitationRowResultStatus,
  InvitationStatus,
} from '../../domain/invitation';
import {
  organizationMemberships,
  roleTemplates,
} from './schema';

type SafeMetadata = Record<string, unknown>;

export const invitationBatches = appSchema.table(
  'invitation_batches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    requestedByUserId: uuid('requested_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 32 })
      .$type<InvitationBatchStatus>()
      .notNull()
      .default('draft'),
    source: varchar('source', { length: 16 })
      .$type<InvitationBatchSource>()
      .notNull(),
    duplicatePolicy: varchar('duplicate_policy', { length: 32 })
      .notNull()
      .default('keep_first'),
    idempotencyKey: varchar('idempotency_key', { length: 200 }).notNull(),
    totalRows: integer('total_rows').notNull().default(0),
    createdCount: integer('created_count').notNull().default(0),
    skippedCount: integer('skipped_count').notNull().default(0),
    failedCount: integer('failed_count').notNull().default(0),
    metadata: jsonb('metadata').$type<SafeMetadata>().notNull().default({}),
    preflightExpiresAt: timestamp('preflight_expires_at', {
      withTimezone: true,
    }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    ...auditColumns(),
  },
  (table) => [
    check(
      'invitation_batches_status_check',
      sql`${table.status} in ('draft', 'preflighted', 'submitting', 'completed', 'partially_completed', 'failed')`
    ),
    check(
      'invitation_batches_source_check',
      sql`${table.source} in ('paste', 'csv')`
    ),
    check(
      'invitation_batches_duplicate_policy_check',
      sql`${table.duplicatePolicy} in ('keep_first')`
    ),
    check(
      'invitation_batches_counts_check',
      sql`${table.totalRows} >= 0 and ${table.createdCount} >= 0 and ${table.skippedCount} >= 0 and ${table.failedCount} >= 0 and (${table.createdCount} + ${table.skippedCount} + ${table.failedCount}) <= ${table.totalRows}`
    ),
    unique('invitation_batches_idempotency_unique').on(
      table.organizationId,
      table.requestedByUserId,
      table.idempotencyKey
    ),
    index('invitation_batches_organization_created_idx').on(
      table.organizationId,
      table.createdAt
    ),
  ]
);

export const invitations = appSchema.table(
  'invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    batchId: uuid('batch_id').references(() => invitationBatches.id, {
      onDelete: 'restrict',
    }),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    normalizedEmail: varchar('normalized_email', { length: 320 }).notNull(),
    invitedUserId: uuid('invited_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    roleTemplateId: uuid('role_template_id')
      .notNull()
      .references(() => roleTemplates.id, { onDelete: 'restrict' }),
    accessScopeType: varchar('access_scope_type', { length: 32 })
      .$type<AccessScopeType>()
      .notNull(),
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    tokenVersion: integer('token_version').notNull().default(1),
    tokenKeyVersion: integer('token_key_version').notNull(),
    status: varchar('status', { length: 32 })
      .$type<InvitationStatus>()
      .notNull()
      .default('pending'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    invitedByUserId: uuid('invited_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    supersededInvitationId: uuid('superseded_invitation_id'),
    acceptedMembershipId: uuid('accepted_membership_id').references(
      () => organizationMemberships.id,
      { onDelete: 'restrict' }
    ),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedByUserId: uuid('revoked_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    expiredAt: timestamp('expired_at', { withTimezone: true }),
    ...auditColumns(),
  },
  (table) => [
    check(
      'invitations_status_check',
      sql`${table.status} in ('pending', 'accepted', 'revoked', 'expired')`
    ),
    check(
      'invitations_access_scope_type_check',
      sql`${table.accessScopeType} in ('organization_only', 'all_governed', 'selected_distributors')`
    ),
    check(
      'invitations_normalized_email_check',
      sql`${table.normalizedEmail} = lower(btrim(${table.normalizedEmail})) and ${table.normalizedEmail} ~ '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$'`
    ),
    check(
      'invitations_token_hash_check',
      sql`${table.tokenHash} ~ '^[0-9a-f]{64}$' and ${table.tokenVersion} > 0 and ${table.tokenKeyVersion} > 0`
    ),
    check(
      'invitations_accepted_state_check',
      sql`(${table.status} = 'accepted') = (${table.acceptedAt} is not null)`
    ),
    check(
      'invitations_accepted_membership_state_check',
      sql`(${table.status} = 'accepted') = (${table.acceptedMembershipId} is not null)`
    ),
    check(
      'invitations_revoked_state_check',
      sql`(${table.status} = 'revoked') = (${table.revokedAt} is not null)`
    ),
    check(
      'invitations_expired_state_check',
      sql`(${table.status} = 'expired') = (${table.expiredAt} is not null)`
    ),
    check(
      'invitations_expiry_after_creation_check',
      sql`${table.expiresAt} > ${table.createdAt}`
    ),
    check(
      'invitations_superseded_distinct_check',
      sql`${table.supersededInvitationId} is null or ${table.supersededInvitationId} <> ${table.id}`
    ),
    uniqueIndex('invitations_pending_email_unique')
      .on(table.organizationId, table.normalizedEmail)
      .where(sql`${table.status} = 'pending'`),
    uniqueIndex('invitations_accepted_membership_unique')
      .on(table.acceptedMembershipId)
      .where(sql`${table.acceptedMembershipId} is not null`),
    uniqueIndex('invitations_superseded_invitation_unique')
      .on(table.supersededInvitationId)
      .where(sql`${table.supersededInvitationId} is not null`),
    foreignKey({
      name: 'invitations_superseded_invitation_id_fk',
      columns: [table.supersededInvitationId],
      foreignColumns: [table.id],
    }).onDelete('restrict'),
    index('invitations_user_status_idx').on(table.invitedUserId, table.status),
    index('invitations_expiry_idx').on(table.status, table.expiresAt),
  ]
);

export const invitationScopeDistributors = appSchema.table(
  'invitation_scope_distributors',
  {
    invitationId: uuid('invitation_id')
      .notNull()
      .references(() => invitations.id, { onDelete: 'cascade' }),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'invitation_scope_distributors_pk',
      columns: [table.invitationId, table.distributorOrganizationId],
    }),
    index('invitation_scope_distributors_distributor_idx').on(
      table.distributorOrganizationId,
      table.invitationId
    ),
  ]
);

export const invitationBatchRows = appSchema.table(
  'invitation_batch_rows',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => invitationBatches.id, { onDelete: 'cascade' }),
    rowNumber: integer('row_number').notNull(),
    clientRowId: varchar('client_row_id', { length: 100 }).notNull(),
    rawEmail: varchar('raw_email', { length: 500 }).notNull(),
    normalizedEmail: varchar('normalized_email', { length: 320 }),
    resolvedUserId: uuid('resolved_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    roleTemplateId: uuid('role_template_id').references(() => roleTemplates.id, {
      onDelete: 'restrict',
    }),
    accessScopeType: varchar('access_scope_type', { length: 32 }).$type<
      AccessScopeType
    >(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    preflightStatus: varchar('preflight_status', { length: 40 })
      .$type<InvitationRowPreflightStatus>()
      .notNull(),
    decision: varchar('decision', { length: 16 }).$type<InvitationRowDecision>(),
    resultStatus: varchar('result_status', { length: 16 })
      .$type<InvitationRowResultStatus>()
      .notNull()
      .default('pending'),
    invitationId: uuid('invitation_id').references(() => invitations.id, {
      onDelete: 'restrict',
    }),
    errorCode: varchar('error_code', { length: 100 }),
    errorDetail: varchar('error_detail', { length: 500 }),
    metadata: jsonb('metadata').$type<SafeMetadata>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('invitation_batch_rows_number_check', sql`${table.rowNumber} > 0`),
    check(
      'invitation_batch_rows_preflight_status_check',
      sql`${table.preflightStatus} in ('ready_new_user', 'ready_existing_user', 'pending_invitation', 'existing_member', 'invalid', 'unauthorized', 'relationship_invalid', 'duplicate_in_batch')`
    ),
    check(
      'invitation_batch_rows_decision_check',
      sql`${table.decision} is null or ${table.decision} in ('invite', 'keep', 'resend', 'replace', 'skip')`
    ),
    check(
      'invitation_batch_rows_result_status_check',
      sql`${table.resultStatus} in ('pending', 'created', 'resent', 'skipped', 'failed')`
    ),
    unique('invitation_batch_rows_number_unique').on(
      table.batchId,
      table.rowNumber
    ),
    unique('invitation_batch_rows_client_id_unique').on(
      table.batchId,
      table.clientRowId
    ),
    uniqueIndex('invitation_batch_rows_invitation_unique')
      .on(table.invitationId)
      .where(sql`${table.invitationId} is not null`),
    index('invitation_batch_rows_batch_result_idx').on(
      table.batchId,
      table.resultStatus,
      table.rowNumber
    ),
  ]
);

export const invitationBatchRowDistributors = appSchema.table(
  'invitation_batch_row_distributors',
  {
    batchRowId: uuid('batch_row_id')
      .notNull()
      .references(() => invitationBatchRows.id, { onDelete: 'cascade' }),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
  },
  (table) => [
    primaryKey({
      name: 'invitation_batch_row_distributors_pk',
      columns: [table.batchRowId, table.distributorOrganizationId],
    }),
  ]
);

export const invitationBatchesRelations = relations(
  invitationBatches,
  ({ one, many }) => ({
    organization: one(organizations, {
      fields: [invitationBatches.organizationId],
      references: [organizations.id],
    }),
    invitations: many(invitations),
    rows: many(invitationBatchRows),
  })
);

export const invitationsRelations = relations(invitations, ({ one, many }) => ({
  batch: one(invitationBatches, {
    fields: [invitations.batchId],
    references: [invitationBatches.id],
  }),
  organization: one(organizations, {
    fields: [invitations.organizationId],
    references: [organizations.id],
  }),
  roleTemplate: one(roleTemplates, {
    fields: [invitations.roleTemplateId],
    references: [roleTemplates.id],
  }),
  selectedDistributors: many(invitationScopeDistributors),
}));

export const invitationBatchRowsRelations = relations(
  invitationBatchRows,
  ({ one, many }) => ({
    batch: one(invitationBatches, {
      fields: [invitationBatchRows.batchId],
      references: [invitationBatches.id],
    }),
    invitation: one(invitations, {
      fields: [invitationBatchRows.invitationId],
      references: [invitations.id],
    }),
    selectedDistributors: many(invitationBatchRowDistributors),
  })
);

export type InvitationRow = typeof invitations.$inferSelect;
export type NewInvitationRow = typeof invitations.$inferInsert;
export type InvitationBatchRow = typeof invitationBatches.$inferSelect;
