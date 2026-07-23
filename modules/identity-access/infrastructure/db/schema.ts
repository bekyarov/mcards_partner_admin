import { relations, sql } from 'drizzle-orm';
import {
  check,
  index,
  jsonb,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from '@/lib/db/schema/auth';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import { auditColumns } from '@/platform/db/columns';
import { appSchema } from '@/platform/db/schemas';
import type {
  AccessScopeType,
  MembershipStatus,
  PermissionRiskLevel,
  RoleScopeType,
  SupportElevationProfile,
  SupportElevationStatus,
} from '../../domain/access';
import type {
  AccessReviewDecision,
  AccessReviewStatus,
} from '../../domain/access-review';

export const permissions = appSchema.table(
  'permissions',
  {
    key: varchar('key', { length: 160 }).primaryKey(),
    description: text('description').notNull(),
    riskLevel: varchar('risk_level', { length: 16 })
      .$type<PermissionRiskLevel>()
      .notNull()
      .default('low'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'permissions_key_format_check',
      sql`${table.key} ~ '^[a-z][a-z0-9]*(\\.[a-z][a-z0-9_]*)+$'`
    ),
    check(
      'permissions_risk_level_check',
      sql`${table.riskLevel} in ('low', 'medium', 'high', 'critical')`
    ),
  ]
);

export const roleTemplates = appSchema.table(
  'role_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    scopeType: varchar('scope_type', { length: 32 })
      .$type<RoleScopeType>()
      .notNull(),
    key: varchar('key', { length: 100 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    ownerOrganizationId: uuid('owner_organization_id').references(
      () => organizations.id,
      { onDelete: 'restrict' }
    ),
    assignabilityRank: smallint('assignability_rank').notNull().default(0),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    ...auditColumns(),
  },
  (table) => [
    check(
      'role_templates_scope_type_check',
      sql`${table.scopeType} in ('platform', 'partner', 'distributor')`
    ),
    check(
      'role_templates_key_format_check',
      sql`${table.key} ~ '^[a-z][a-z0-9_]*$'`
    ),
    check(
      'role_templates_assignability_rank_check',
      sql`${table.assignabilityRank} >= 0`
    ),
    check(
      'role_templates_platform_owner_check',
      sql`${table.scopeType} <> 'platform' or ${table.ownerOrganizationId} is null`
    ),
    uniqueIndex('role_templates_platform_key_unique')
      .on(table.scopeType, table.key)
      .where(sql`${table.ownerOrganizationId} is null`),
    uniqueIndex('role_templates_owner_key_unique')
      .on(table.ownerOrganizationId, table.key)
      .where(sql`${table.ownerOrganizationId} is not null`),
  ]
);

export const roleTemplatePermissions = appSchema.table(
  'role_template_permissions',
  {
    roleTemplateId: uuid('role_template_id')
      .notNull()
      .references(() => roleTemplates.id, { onDelete: 'cascade' }),
    permissionKey: varchar('permission_key', { length: 160 })
      .notNull()
      .references(() => permissions.key, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'role_template_permissions_pk',
      columns: [table.roleTemplateId, table.permissionKey],
    }),
  ]
);

export const organizationMemberships = appSchema.table(
  'organization_memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 32 })
      .$type<MembershipStatus>()
      .notNull()
      .default('active'),
    validFrom: timestamp('valid_from', { withTimezone: true }).notNull(),
    validUntil: timestamp('valid_until', { withTimezone: true }),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    ...auditColumns(),
  },
  (table) => [
    check(
      'organization_memberships_status_check',
      sql`${table.status} in ('active', 'suspended', 'ended')`
    ),
    check(
      'organization_memberships_valid_period_check',
      sql`${table.validUntil} is null or ${table.validUntil} > ${table.validFrom}`
    ),
    check(
      'organization_memberships_ended_state_check',
      sql`(${table.status} = 'ended') = (${table.endedAt} is not null)`
    ),
    check(
      'organization_memberships_ended_period_check',
      sql`${table.status} <> 'ended' or (${table.validUntil} is not null and ${table.endedAt} = ${table.validUntil})`
    ),
    index('organization_memberships_current_lookup_idx').on(
      table.userId,
      table.organizationId,
      table.status,
      table.validFrom,
      table.validUntil
    ),
    uniqueIndex('organization_memberships_non_ended_unique')
      .on(table.userId, table.organizationId)
      .where(sql`${table.status} <> 'ended'`),
  ]
);

export const membershipRoles = appSchema.table(
  'membership_roles',
  {
    membershipId: uuid('membership_id')
      .notNull()
      .references(() => organizationMemberships.id, { onDelete: 'cascade' }),
    roleTemplateId: uuid('role_template_id')
      .notNull()
      .references(() => roleTemplates.id, { onDelete: 'restrict' }),
    grantedByUserId: uuid('granted_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    grantedAt: timestamp('granted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'membership_roles_pk',
      columns: [table.membershipId, table.roleTemplateId],
    }),
  ]
);

export const membershipAccessScopes = appSchema.table(
  'membership_access_scopes',
  {
    membershipId: uuid('membership_id')
      .primaryKey()
      .references(() => organizationMemberships.id, { onDelete: 'cascade' }),
    scopeType: varchar('scope_type', { length: 32 })
      .$type<AccessScopeType>()
      .notNull(),
    grantedByUserId: uuid('granted_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    grantedAt: timestamp('granted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'membership_access_scopes_type_check',
      sql`${table.scopeType} in ('organization_only', 'all_governed', 'selected_distributors')`
    ),
  ]
);

export const membershipScopeDistributors = appSchema.table(
  'membership_scope_distributors',
  {
    membershipId: uuid('membership_id')
      .notNull()
      .references(() => membershipAccessScopes.membershipId, {
        onDelete: 'cascade',
      }),
    distributorOrganizationId: uuid('distributor_organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    grantedAt: timestamp('granted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'membership_scope_distributors_pk',
      columns: [table.membershipId, table.distributorOrganizationId],
    }),
    index('membership_scope_distributors_distributor_idx').on(
      table.distributorOrganizationId,
      table.membershipId
    ),
  ]
);

export const platformMemberships = appSchema.table(
  'platform_memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 32 })
      .$type<MembershipStatus>()
      .notNull()
      .default('active'),
    validFrom: timestamp('valid_from', { withTimezone: true }).notNull(),
    validUntil: timestamp('valid_until', { withTimezone: true }),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    ...auditColumns(),
  },
  (table) => [
    check(
      'platform_memberships_status_check',
      sql`${table.status} in ('active', 'suspended', 'ended')`
    ),
    check(
      'platform_memberships_valid_period_check',
      sql`${table.validUntil} is null or ${table.validUntil} > ${table.validFrom}`
    ),
    check(
      'platform_memberships_ended_state_check',
      sql`(${table.status} = 'ended') = (${table.endedAt} is not null)`
    ),
    check(
      'platform_memberships_ended_period_check',
      sql`${table.status} <> 'ended' or (${table.validUntil} is not null and ${table.endedAt} = ${table.validUntil})`
    ),
    index('platform_memberships_current_lookup_idx').on(
      table.userId,
      table.status,
      table.validFrom,
      table.validUntil
    ),
    uniqueIndex('platform_memberships_non_ended_unique')
      .on(table.userId)
      .where(sql`${table.status} <> 'ended'`),
  ]
);

export const platformMembershipRoles = appSchema.table(
  'platform_membership_roles',
  {
    platformMembershipId: uuid('platform_membership_id')
      .notNull()
      .references(() => platformMemberships.id, { onDelete: 'cascade' }),
    roleTemplateId: uuid('role_template_id')
      .notNull()
      .references(() => roleTemplates.id, { onDelete: 'restrict' }),
    grantedByUserId: uuid('granted_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    grantedAt: timestamp('granted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'platform_membership_roles_pk',
      columns: [table.platformMembershipId, table.roleTemplateId],
    }),
  ]
);

export const supportElevationRequests = appSchema.table(
  'support_elevation_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requesterUserId: uuid('requester_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    profile: varchar('profile', { length: 32 })
      .$type<SupportElevationProfile>()
      .notNull(),
    status: varchar('status', { length: 24 })
      .$type<SupportElevationStatus>()
      .notNull()
      .default('requested'),
    reason: text('reason').notNull(),
    durationMinutes: smallint('duration_minutes').notNull(),
    assignabilityRank: smallint('assignability_rank').notNull().default(0),
    requestedAt: timestamp('requested_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    rejectedByUserId: uuid('rejected_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    rejectedAt: timestamp('rejected_at', { withTimezone: true }),
    revokedByUserId: uuid('revoked_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    decisionReason: text('decision_reason'),
    ...auditColumns(),
  },
  (table) => [
    check(
      'support_elevation_requests_profile_check',
      sql`${table.profile} in ('read_only', 'user_support')`
    ),
    check(
      'support_elevation_requests_status_check',
      sql`${table.status} in ('requested', 'approved', 'rejected', 'revoked')`
    ),
    check(
      'support_elevation_requests_duration_check',
      sql`${table.durationMinutes} between 15 and 240`
    ),
    check(
      'support_elevation_requests_rank_check',
      sql`${table.assignabilityRank} between 0 and 80`
    ),
    check(
      'support_elevation_requests_approval_shape_check',
      sql`(${table.status} = 'approved') = (${table.approvedByUserId} is not null and ${table.approvedAt} is not null and ${table.expiresAt} is not null and ${table.revokedAt} is null)`
    ),
    check(
      'support_elevation_requests_rejection_shape_check',
      sql`(${table.status} = 'rejected') = (${table.rejectedByUserId} is not null and ${table.rejectedAt} is not null)`
    ),
    check(
      'support_elevation_requests_revocation_shape_check',
      sql`(${table.status} = 'revoked') = (${table.revokedByUserId} is not null and ${table.revokedAt} is not null)`
    ),
    uniqueIndex('support_elevation_requests_open_unique')
      .on(table.requesterUserId, table.organizationId)
      .where(sql`${table.status} = 'requested'`),
    index('support_elevation_requests_status_requested_idx').on(
      table.status,
      table.requestedAt
    ),
    index('support_elevation_requests_active_lookup_idx').on(
      table.requesterUserId,
      table.organizationId,
      table.status,
      table.expiresAt
    ),
  ]
);

export const supportElevationPermissions = appSchema.table(
  'support_elevation_permissions',
  {
    requestId: uuid('request_id')
      .notNull()
      .references(() => supportElevationRequests.id, { onDelete: 'restrict' }),
    permissionKey: varchar('permission_key', { length: 160 })
      .notNull()
      .references(() => permissions.key, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'support_elevation_permissions_pk',
      columns: [table.requestId, table.permissionKey],
    }),
  ]
);

type AccessReviewSnapshot = {
  roleTemplateKeys: string[];
  accessScopeType: AccessScopeType | null;
  distributorOrganizationIds: string[];
  validFrom: string;
  validUntil: string | null;
};

export const accessReviews = appSchema.table(
  'access_reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 24 })
      .$type<AccessReviewStatus>()
      .notNull()
      .default('open'),
    periodStartedAt: timestamp('period_started_at', {
      withTimezone: true,
    }).notNull(),
    openedAt: timestamp('opened_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    completedByUserId: uuid('completed_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledByUserId: uuid('cancelled_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    summary: jsonb('summary').$type<Record<string, number>>().notNull().default({}),
    ...auditColumns(),
  },
  (table) => [
    check(
      'access_reviews_status_check',
      sql`${table.status} in ('open', 'completed', 'cancelled')`
    ),
    check(
      'access_reviews_period_check',
      sql`${table.dueAt} > ${table.openedAt} and ${table.openedAt} >= ${table.periodStartedAt}`
    ),
    check(
      'access_reviews_completion_check',
      sql`(${table.status} = 'completed') = (${table.completedAt} is not null and ${table.completedByUserId} is not null)`
    ),
    check(
      'access_reviews_cancellation_check',
      sql`(${table.status} = 'cancelled') = (${table.cancelledAt} is not null and ${table.cancelledByUserId} is not null)`
    ),
    uniqueIndex('access_reviews_open_organization_unique')
      .on(table.organizationId)
      .where(sql`${table.status} = 'open'`),
    index('access_reviews_due_idx').on(table.status, table.dueAt),
    index('access_reviews_organization_opened_idx').on(
      table.organizationId,
      table.openedAt
    ),
  ]
);

export const accessReviewItems = appSchema.table(
  'access_review_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    reviewId: uuid('review_id')
      .notNull()
      .references(() => accessReviews.id, { onDelete: 'cascade' }),
    membershipId: uuid('membership_id')
      .notNull()
      .references(() => organizationMemberships.id, { onDelete: 'restrict' }),
    subjectUserId: uuid('subject_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    snapshot: jsonb('snapshot').$type<AccessReviewSnapshot>().notNull(),
    decision: varchar('decision', { length: 32 })
      .$type<AccessReviewDecision>()
      .notNull()
      .default('pending'),
    decisionReason: text('decision_reason'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decidedByUserId: uuid('decided_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'access_review_items_decision_check',
      sql`${table.decision} in ('pending', 'retain', 'revoke_requested', 'change_requested')`
    ),
    check(
      'access_review_items_decided_check',
      sql`(${table.decision} = 'pending') = (${table.decidedAt} is null and ${table.decidedByUserId} is null)`
    ),
    uniqueIndex('access_review_items_review_membership_unique').on(
      table.reviewId,
      table.membershipId
    ),
    index('access_review_items_review_decision_idx').on(
      table.reviewId,
      table.decision
    ),
  ]
);

export const organizationMembershipsRelations = relations(
  organizationMemberships,
  ({ one, many }) => ({
    user: one(users, {
      fields: [organizationMemberships.userId],
      references: [users.id],
    }),
    organization: one(organizations, {
      fields: [organizationMemberships.organizationId],
      references: [organizations.id],
    }),
    roles: many(membershipRoles),
    accessScope: one(membershipAccessScopes),
  })
);

export const roleTemplatesRelations = relations(roleTemplates, ({ one, many }) => ({
  ownerOrganization: one(organizations, {
    fields: [roleTemplates.ownerOrganizationId],
    references: [organizations.id],
  }),
  permissions: many(roleTemplatePermissions),
  membershipRoles: many(membershipRoles),
  platformMembershipRoles: many(platformMembershipRoles),
}));

export const membershipRolesRelations = relations(membershipRoles, ({ one }) => ({
  membership: one(organizationMemberships, {
    fields: [membershipRoles.membershipId],
    references: [organizationMemberships.id],
  }),
  roleTemplate: one(roleTemplates, {
    fields: [membershipRoles.roleTemplateId],
    references: [roleTemplates.id],
  }),
}));

export const membershipAccessScopesRelations = relations(
  membershipAccessScopes,
  ({ one, many }) => ({
    membership: one(organizationMemberships, {
      fields: [membershipAccessScopes.membershipId],
      references: [organizationMemberships.id],
    }),
    selectedDistributors: many(membershipScopeDistributors),
  })
);

export const membershipScopeDistributorsRelations = relations(
  membershipScopeDistributors,
  ({ one }) => ({
    accessScope: one(membershipAccessScopes, {
      fields: [membershipScopeDistributors.membershipId],
      references: [membershipAccessScopes.membershipId],
    }),
    distributorOrganization: one(organizations, {
      fields: [membershipScopeDistributors.distributorOrganizationId],
      references: [organizations.id],
    }),
  })
);

export const platformMembershipsRelations = relations(
  platformMemberships,
  ({ one, many }) => ({
    user: one(users, {
      fields: [platformMemberships.userId],
      references: [users.id],
    }),
    roles: many(platformMembershipRoles),
  })
);

export const platformMembershipRolesRelations = relations(
  platformMembershipRoles,
  ({ one }) => ({
    membership: one(platformMemberships, {
      fields: [platformMembershipRoles.platformMembershipId],
      references: [platformMemberships.id],
    }),
    roleTemplate: one(roleTemplates, {
      fields: [platformMembershipRoles.roleTemplateId],
      references: [roleTemplates.id],
    }),
  })
);

export type OrganizationMembershipRow =
  typeof organizationMemberships.$inferSelect;
export type NewOrganizationMembershipRow =
  typeof organizationMemberships.$inferInsert;
export type RoleTemplateRow = typeof roleTemplates.$inferSelect;
export type PermissionRow = typeof permissions.$inferSelect;
