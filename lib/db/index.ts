import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { loadDatabaseRuntimeConfig } from '@/platform/config/environment';
import * as schema from './schema';

const databaseConfig = loadDatabaseRuntimeConfig(process.env);

const client = postgres(databaseConfig.runtimeUrl, {
  connect_timeout: databaseConfig.connectTimeoutSeconds,
  prepare: databaseConfig.usesPreparedStatements,
});

export const db = drizzle(client, { schema });

export type Database = typeof db;
export type DatabaseTransaction = Parameters<
  Parameters<Database['transaction']>[0]
>[0];
export type DatabaseExecutor = Database | DatabaseTransaction;
