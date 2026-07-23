import { config } from 'dotenv';
import { defineConfig } from 'drizzle-kit';
import { loadMigrationDatabaseConfig } from './platform/config/environment';

config({ path: '.env.local' });
const databaseConfig = loadMigrationDatabaseConfig(process.env);

export default defineConfig({
  schema: './lib/db/schema/index.ts',
  out: './db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: databaseConfig.migrationUrl,
  },
});
