import { sql } from 'drizzle-orm';
import { check, index, unique, uniqueIndex, uuid, varchar, text, boolean, timestamp } from 'drizzle-orm/pg-core';
import { identitySchema } from '@/platform/db/schemas';

// ============================================
// Users Table
// ============================================

export const users = identitySchema.table(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: varchar('email', { length: 255 }).notNull().unique(),
    name: varchar('name', { length: 100 }),
    image: text('image'),
    emailVerified: boolean('email_verified').notNull().default(false),
    identityStatus: varchar('identity_status', { length: 16 })
      .$type<'active' | 'disabled' | 'archived'>()
      .notNull()
      .default('active'),
    disabledAt: timestamp('disabled_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
    phone: varchar('phone', { length: 20 }),
  },
  (table) => [
    check(
      'users_identity_status_check',
      sql`${table.identityStatus} in ('active', 'disabled', 'archived')`
    ),
    check(
      'users_disabled_state_check',
      sql`(${table.identityStatus} = 'disabled') = (${table.disabledAt} is not null)`
    ),
    check(
      'users_archived_state_check',
      sql`(${table.identityStatus} = 'archived') = (${table.archivedAt} is not null)`
    ),
    index('users_identity_status_idx').on(table.identityStatus, table.createdAt),
    uniqueIndex('users_normalized_email_unique').on(sql`lower(${table.email})`),
  ]
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

// ============================================
// Accounts Table (BetterAuth)
// ============================================

export const accounts = identitySchema.table(
  'accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: text('scope'),
    idToken: text('id_token'),
    password: text('password'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    unique('accounts_provider_account_unique').on(
      table.providerId,
      table.accountId
    ),
    index('accounts_user_idx').on(table.userId),
  ]
);

export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;

// ============================================
// Sessions Table (BetterAuth)
// ============================================

export const sessions = identitySchema.table(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('sessions_user_idx').on(table.userId),
    index('sessions_expiry_idx').on(table.expiresAt),
  ]
);

export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;

// ============================================
// Verification Table (BetterAuth)
// ============================================

export const verification = identitySchema.table(
  'verification',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('verification_identifier_idx').on(table.identifier),
    index('verification_expiry_idx').on(table.expiresAt),
  ]
);
