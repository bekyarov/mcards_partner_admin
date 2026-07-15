import { pgTable, uuid, varchar, text, boolean, timestamp } from 'drizzle-orm/pg-core';

// ============================================
// User Roles
// ============================================

export const userRoleEnum = ['user', 'partner_admin', 'network_admin', 'admin'] as const;
export type UserRole = (typeof userRoleEnum)[number];

export function isUserRole(role: unknown): role is UserRole {
  return typeof role === 'string' && userRoleEnum.includes(role as UserRole);
}

export function toUserRole(role: unknown, defaultRole: UserRole = 'user'): UserRole {
  return isUserRole(role) ? role : defaultRole;
}

export function isAdmin(user: { role?: unknown } | null | undefined): boolean {
  return user?.role === 'admin' || user?.role === 'partner_admin' || user?.role === 'network_admin';
}

// ============================================
// Users Table
// ============================================

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  name: varchar('name', { length: 100 }),
  image: text('image'),
  emailVerified: boolean('email_verified').notNull().default(false),
  role: varchar('role', { length: 20 }).notNull().default('user'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  // mCards-specific fields
  phone: varchar('phone', { length: 20 }),
  mcardCardholderId: varchar('mcard_cardholder_id', { length: 100 }).unique(),
  mcardCardholderCardId: varchar('mcard_cardholder_card_id', { length: 100 }),
  mcardAccessToken: text('mcard_access_token'),
  mcardRefreshToken: text('mcard_refresh_token'),
  mcardTokenExpiry: timestamp('mcard_token_expiry'),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

// ============================================
// Accounts Table (BetterAuth)
// ============================================

export const accounts = pgTable('accounts', {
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
});

export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;

// ============================================
// Sessions Table (BetterAuth)
// ============================================

export const sessions = pgTable('sessions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;

// ============================================
// Verification Table (BetterAuth)
// ============================================

export const verification = pgTable('verification', {
  id: uuid('id').defaultRandom().primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});
