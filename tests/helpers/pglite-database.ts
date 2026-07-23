import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '../../lib/db/schema';

type Journal = {
  entries: Array<{ tag: string }>;
};

const migrationDirectory = resolve(process.cwd(), 'db/migrations');

export function migrationJournal(): Journal {
  return JSON.parse(
    readFileSync(resolve(migrationDirectory, 'meta/_journal.json'), 'utf8')
  ) as Journal;
}

export function migrationSql(tag: string) {
  return readFileSync(resolve(migrationDirectory, `${tag}.sql`), 'utf8')
    .replaceAll('--> statement-breakpoint', '');
}

export async function createMigratedTestDatabase(
  entries = migrationJournal().entries
) {
  const client = new PGlite({ extensions: { btree_gist } });
  await client.waitReady;
  for (const entry of entries) {
    await client.exec(migrationSql(entry.tag));
  }
  return {
    client,
    database: drizzle(client, { schema }),
  };
}
