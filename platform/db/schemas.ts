import { pgSchema } from 'drizzle-orm/pg-core';

export const identitySchema = pgSchema('identity');
export const appSchema = pgSchema('app');
export const internalSchema = pgSchema('internal');
export const analyticsSchema = pgSchema('analytics');
