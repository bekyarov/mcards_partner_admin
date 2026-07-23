import { config } from 'dotenv';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '@/lib/db/schema';
import { syncSystemAuthorizationCatalog } from './authorization-catalog';

config({ path: '.env.local' });

async function main() {
  const connectionString =
    process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!connectionString) throw new Error('Migration database URL is required');
  const client = postgres(connectionString, { prepare: false, max: 1 });
  try {
    const database = drizzle(client, { schema });
    const result = await syncSystemAuthorizationCatalog(database);
    console.log(JSON.stringify(result));
  } finally {
    await client.end();
  }
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
