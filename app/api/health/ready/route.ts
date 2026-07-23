import { NextResponse } from 'next/server';
import migrationJournal from '@/db/migrations/meta/_journal.json';
import { db } from '@/lib/db';
import { resolveAuthEnabled } from '@/lib/auth/config';
import {
  databaseProbe,
  evaluateReadiness,
  migrationProbe,
  workerHeartbeatProbe,
} from '@/platform/health';

export const dynamic = 'force-dynamic';

function expectedMigrationTimestamp() {
  const latestMigration = migrationJournal.entries.at(-1);
  if (!latestMigration) {
    throw new Error('Migration journal is empty');
  }
  return latestMigration.when;
}
const expectedMigrationCreatedAt = expectedMigrationTimestamp();

export async function GET() {
  const requireWorker =
    process.env.REQUIRE_WORKER_HEARTBEAT === 'true'
    || process.env.NODE_ENV === 'production';
  const result = await evaluateReadiness({
    timeoutMs: positiveInteger(
      process.env.HEALTH_PROBE_TIMEOUT_MS,
      2_000,
      250,
      10_000
    ),
    checks: [
      {
        name: 'configuration',
        critical: true,
        probe: async () => {
          resolveAuthEnabled(process.env);
          return { status: 'ready', code: 'configuration_safe' };
        },
      },
      {
        name: 'database',
        critical: true,
        probe: databaseProbe(db),
      },
      {
        name: 'migrations',
        critical: true,
        probe: migrationProbe(db, expectedMigrationCreatedAt),
      },
      {
        name: 'outbox_worker',
        critical: requireWorker,
        probe: workerHeartbeatProbe(db, {
          serviceName: 'jobs.outbox_http',
          maximumAgeSeconds: positiveInteger(
            process.env.WORKER_HEARTBEAT_MAX_AGE_SECONDS,
            900,
            30,
            86_400
          ),
        }),
      },
    ],
  });

  return NextResponse.json(result, {
    status: result.status === 'not_ready' ? 503 : 200,
    headers: {
      'cache-control': 'no-store',
    },
  });
}

function positiveInteger(
  value: string | undefined,
  fallback: number,
  minimum: number,
  maximum: number
) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= minimum && parsed <= maximum
    ? parsed
    : fallback;
}
