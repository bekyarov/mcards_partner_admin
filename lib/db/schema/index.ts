// Auth tables
export * from './auth';
export * from '@/modules/organizations/infrastructure/db/schema';
export * from '@/modules/identity-access/infrastructure/db/schema';
export * from '@/modules/identity-access/infrastructure/db/invitation-schema';
export * from '@/modules/governance-audit/infrastructure/db/schema';
export * from '@/modules/program-config/infrastructure/db/schema';
export * from '@/modules/sites/infrastructure/db/schema';
export * from '@/modules/integrations-mcards/infrastructure/db/schema';
export * from '@/modules/operational-data/infrastructure/db/schema';
export * from '@/platform/jobs/infrastructure/db/schema';
export * from '@/platform/idempotency/infrastructure/db/schema';
export * from '@/platform/health/infrastructure/db/schema';
export { appSchema, internalSchema } from '@/platform/db/schemas';

// Relations
import { relations } from 'drizzle-orm';
import { users } from './auth';
import { accounts } from './auth';
import { sessions } from './auth';

export const usersRelations = relations(users, ({ many }) => ({
  accounts: many(accounts),
  sessions: many(sessions),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, {
    fields: [accounts.userId],
    references: [users.id],
  }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userId],
    references: [users.id],
  }),
}));
