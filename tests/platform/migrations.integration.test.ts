import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { afterEach, describe, expect, it } from 'vitest';

type Journal = {
  entries: Array<{ tag: string }>;
};

const migrationDirectory = resolve(process.cwd(), 'db/migrations');
const journal = JSON.parse(
  readFileSync(resolve(migrationDirectory, 'meta/_journal.json'), 'utf8')
) as Journal;
const databases: PGlite[] = [];

function migrationSql(tag: string) {
  return readFileSync(resolve(migrationDirectory, `${tag}.sql`), 'utf8')
    .replaceAll('--> statement-breakpoint', '');
}

async function createDatabase() {
  const database = new PGlite({ extensions: { btree_gist } });
  databases.push(database);
  await database.waitReady;
  return database;
}

async function applyMigrations(
  database: PGlite,
  entries: Journal['entries']
) {
  for (const entry of entries) {
    await database.exec(migrationSql(entry.tag));
  }
}

afterEach(async () => {
  await Promise.all(databases.splice(0).map((database) => database.close()));
});

describe.sequential('PostgreSQL migrations', () => {
  it('applies the complete ledger to an empty database', async () => {
    const database = await createDatabase();
    await applyMigrations(database, journal.entries);

    const schemas = await database.query<{ schema_name: string }>(
      `select schema_name
         from information_schema.schemata
        where schema_name in ('app', 'identity', 'internal', 'analytics')
        order by schema_name`
    );
    expect(schemas.rows.map(({ schema_name }) => schema_name)).toEqual([
      'analytics',
      'app',
      'identity',
      'internal',
    ]);

    const heartbeat = await database.query<{ exists: boolean }>(
      `select exists (
         select 1
           from information_schema.tables
          where table_schema = 'internal'
            and table_name = 'service_heartbeats'
       ) as exists`
    );
    expect(heartbeat.rows[0]?.exists).toBe(true);

    const identityTables = await database.query<{
      table_schema: string;
      table_name: string;
    }>(
      `select table_schema, table_name
         from information_schema.tables
        where table_name in ('users', 'accounts', 'sessions', 'verification')
        order by table_name`
    );
    expect(identityTables.rows).toEqual([
      { table_schema: 'identity', table_name: 'accounts' },
      { table_schema: 'identity', table_name: 'sessions' },
      { table_schema: 'identity', table_name: 'users' },
      { table_schema: 'identity', table_name: 'verification' },
    ]);
  }, 30_000);

  it('upgrades the committed 0012 baseline through current migrations', async () => {
    const database = await createDatabase();
    const baselineEnd = journal.entries.findIndex(
      ({ tag }) => tag === '0012_sudden_drax'
    );
    expect(baselineEnd).toBeGreaterThanOrEqual(0);

    await applyMigrations(database, journal.entries.slice(0, baselineEnd + 1));
    const userId = '6d89a2dc-ef5e-4076-a22b-358da22ccf70';
    await database.exec(`
      insert into public.users (
        id, email, name, email_verified, role, identity_status
      ) values (
        '${userId}', 'operator@example.test', 'Operator', true,
        'partner_admin', 'active'
      );
      insert into public.accounts (
        id, user_id, account_id, provider_id, password
      ) values (
        '911ebce3-745a-412c-969c-36a05add5969', '${userId}',
        'operator@example.test', 'credential', 'password-hash'
      );
      insert into public.sessions (
        id, user_id, token, expires_at
      ) values (
        'f3c24c89-cf58-41e6-b947-cb53ec27ba87', '${userId}',
        'opaque-session-token', '2026-08-01T00:00:00Z'
      );
    `);
    await applyMigrations(database, journal.entries.slice(baselineEnd + 1));

    const constraints = await database.query<{ constraint_name: string }>(
      `select constraint_name
         from information_schema.table_constraints
        where constraint_schema = 'internal'
          and constraint_name in (
            'service_heartbeats_state_check',
            'job_attempts_outcome_check'
          )
        order by constraint_name`
    );
    expect(constraints.rows.map(({ constraint_name }) => constraint_name)).toEqual([
      'job_attempts_outcome_check',
      'service_heartbeats_state_check',
    ]);

    const migratedIdentity = await database.query<{
      email: string;
      session_count: number;
      account_count: number;
    }>(
      `select u.email,
              (select count(*)::int from identity.sessions s where s.user_id = u.id) session_count,
              (select count(*)::int from identity.accounts a where a.user_id = u.id) account_count
         from identity.users u
        where u.id = '${userId}'`
    );
    expect(migratedIdentity.rows).toEqual([
      {
        email: 'operator@example.test',
        session_count: 1,
        account_count: 1,
      },
    ]);
    const legacyRole = await database.query<{ exists: boolean }>(
      `select exists (
         select 1 from information_schema.columns
          where table_schema = 'identity'
            and table_name = 'users'
            and column_name = 'role'
       ) as exists`
    );
    expect(legacyRole.rows[0]?.exists).toBe(false);
  }, 30_000);

  it('backfills legacy Amber records with fail-closed local defaults', async () => {
    const database = await createDatabase();
    const backfillIndex = journal.entries.findIndex(
      ({ tag }) => tag === '0022_amber_backfill'
    );
    expect(backfillIndex).toBeGreaterThan(0);
    await applyMigrations(database, journal.entries.slice(0, backfillIndex));
    await database.exec(`
      insert into identity.users (id, email, identity_status)
      values (
        'c7000000-0000-4000-8000-000000000001',
        'legacy-amber@example.test',
        'active'
      );
      insert into app.organizations (id, type, name, slug)
      values
        (
          'a7000000-0000-4000-8000-000000000001',
          'partner',
          'Legacy Agency',
          'legacy-agency'
        ),
        (
          'd7000000-0000-4000-8000-000000000001',
          'distributor',
          'Legacy Distributor',
          'legacy-distributor'
        );
      insert into app.organization_memberships (
        id, user_id, organization_id, status, valid_from
      ) values (
        'b7000000-0000-4000-8000-000000000001',
        'c7000000-0000-4000-8000-000000000001',
        'd7000000-0000-4000-8000-000000000001',
        'active',
        '2026-01-01'
      );
    `);
    await applyMigrations(database, journal.entries.slice(backfillIndex));
    const result = await database.query<{
      partner_profiles: number;
      distributor_profiles: number;
      organization_scopes: number;
      distributor_launches: number;
      launch_state: string;
      readiness_status: string;
    }>(`
      select
        (select count(*)::int from app.partner_profiles) partner_profiles,
        (select count(*)::int from app.distributor_profiles) distributor_profiles,
        (select count(*)::int from app.membership_access_scopes
          where scope_type = 'organization_only') organization_scopes,
        (select count(*)::int from app.distributor_launches) distributor_launches,
        (select state from app.distributor_launches
          where distributor_organization_id = 'd7000000-0000-4000-8000-000000000001') launch_state,
        (select readiness_status from app.distributor_launches
          where distributor_organization_id = 'd7000000-0000-4000-8000-000000000001') readiness_status
    `);
    expect(result.rows).toEqual([
      {
        partner_profiles: 1,
        distributor_profiles: 1,
        organization_scopes: 1,
        distributor_launches: 1,
        launch_state: 'mapping_required',
        readiness_status: 'unknown',
      },
    ]);
  }, 30_000);

  it('normalizes legacy vertical labels and pins immutable catalog versions', async () => {
    const database = await createDatabase();
    const verticalIndex = journal.entries.findIndex(
      ({ tag }) => tag === '0036_busy_snowbird'
    );
    expect(verticalIndex).toBeGreaterThan(0);
    await applyMigrations(database, journal.entries.slice(0, verticalIndex));
    await database.exec(`
      insert into app.organizations (id, type, name, slug)
      values
        (
          'd8000000-0000-4000-8000-000000000001',
          'distributor',
          'Legacy Sports Club',
          'legacy-sports-club'
        ),
        (
          'd8000000-0000-4000-8000-000000000002',
          'distributor',
          'Legacy Health Program',
          'legacy-health-program'
        );
      insert into app.distributor_profiles (organization_id, vertical)
      values
        (
          'd8000000-0000-4000-8000-000000000001',
          'Sports Team'
        ),
        (
          'd8000000-0000-4000-8000-000000000002',
          'Healthcare'
        );
    `);
    await applyMigrations(database, journal.entries.slice(verticalIndex));

    const assignments = await database.query<{
      organization_id: string;
      vertical_key: string;
      vertical_version_id: string;
      legacy_vertical_label: string | null;
    }>(`
      select
        organization_id,
        vertical_key,
        vertical_version_id,
        legacy_vertical_label
      from app.distributor_profiles
      order by organization_id
    `);
    expect(assignments.rows).toEqual([
      {
        organization_id: 'd8000000-0000-4000-8000-000000000001',
        vertical_key: 'sports_team',
        vertical_version_id: '40000000-0000-4000-8000-000000000009',
        legacy_vertical_label: null,
      },
      {
        organization_id: 'd8000000-0000-4000-8000-000000000002',
        vertical_key: 'general',
        vertical_version_id: '40000000-0000-4000-8000-000000000001',
        legacy_vertical_label: 'Healthcare',
      },
    ]);
    const catalog = await database.query<{ count: number }>(
      `select count(*)::integer as count
         from app.vertical_catalog
        where current_published_version_id is not null`
    );
    expect(catalog.rows[0]?.count).toBe(9);
  }, 30_000);
});
