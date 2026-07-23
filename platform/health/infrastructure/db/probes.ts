import { sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { databaseTimestamp } from '@/platform/db/timestamp';

type QueryRows = Array<Record<string, unknown>>;

function rowsOf(result: unknown): QueryRows {
  return Array.isArray(result) ? (result as QueryRows) : [];
}

export function databaseProbe(database: Database) {
  return async () => {
    await database.execute(sql`select 1 as ready`);
    return { status: 'ready', code: 'database_reachable' } as const;
  };
}

export function migrationProbe(database: Database, expectedCreatedAt: number) {
  return async () => {
    const result = await database.execute(sql`
      select coalesce(max(created_at), 0)::text as latest_created_at
      from drizzle.__drizzle_migrations
    `);
    const latest = Number(rowsOf(result)[0]?.latest_created_at ?? 0);
    return latest >= expectedCreatedAt
      ? ({ status: 'ready', code: 'migrations_current' } as const)
      : ({ status: 'failed', code: 'migrations_pending' } as const);
  };
}

export function workerHeartbeatProbe(
  database: Database,
  input: {
    serviceName: string;
    maximumAgeSeconds: number;
  }
) {
  return async () => {
    const result = await database.execute(sql`
      select last_seen_at
      from internal.service_heartbeats
      where service_name = ${input.serviceName}
      limit 1
    `);
    const value = rowsOf(result)[0]?.last_seen_at;
    if (!value || !(value instanceof Date || typeof value === 'string')) {
      return { status: 'degraded', code: 'worker_not_observed' } as const;
    }
    const ageMilliseconds = Date.now() - databaseTimestamp(value).getTime();
    return ageMilliseconds <= input.maximumAgeSeconds * 1_000
      ? ({ status: 'ready', code: 'worker_recent' } as const)
      : ({ status: 'degraded', code: 'worker_stale' } as const);
  };
}
