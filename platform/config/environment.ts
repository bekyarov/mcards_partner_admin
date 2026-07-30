import { z } from 'zod';

export type EnvironmentSource = Readonly<Record<string, string | undefined>>;

export class EnvironmentConfigurationError extends Error {
  constructor(
    public readonly code: string,
    public readonly variables: readonly string[],
    message: string
  ) {
    super(message);
    this.name = 'EnvironmentConfigurationError';
  }
}

const postgresUrlSchema = z
  .url()
  .refine((value) => ['postgres:', 'postgresql:'].includes(new URL(value).protocol), {
    message: 'must be a PostgreSQL URL',
  });

function required(
  environment: EnvironmentSource,
  variable: string
): string {
  const value = environment[variable]?.trim();
  if (!value) {
    throw new EnvironmentConfigurationError(
      'missing_environment_variable',
      [variable],
      `Required server environment variable ${variable} is not configured`
    );
  }
  return value;
}

function postgresUrl(
  environment: EnvironmentSource,
  variable: string
): URL {
  const value = required(environment, variable);
  const parsed = postgresUrlSchema.safeParse(value);
  if (!parsed.success) {
    throw new EnvironmentConfigurationError(
      'invalid_database_url',
      [variable],
      `${variable} must be a valid PostgreSQL connection URL`
    );
  }
  return new URL(parsed.data);
}

function isProduction(environment: EnvironmentSource) {
  return environment.NODE_ENV === 'production';
}

function strongSecret(
  environment: EnvironmentSource,
  variable: string,
  minimumLength = 32
) {
  const secret = required(environment, variable);
  if (isProduction(environment) && secret.length < minimumLength) {
    throw new EnvironmentConfigurationError(
      'weak_server_secret',
      [variable],
      `${variable} does not meet the production strength requirement`
    );
  }
  return secret;
}

function rejectOwnerLikeRuntimeUser(url: URL) {
  const runtimeUser = decodeURIComponent(url.username).toLowerCase();
  const forbidden = new Set([
    'postgres',
    'supabase_admin',
    'app_migrator',
    'rds_superuser',
  ]);
  if (forbidden.has(runtimeUser)) {
    throw new EnvironmentConfigurationError(
      'unsafe_database_runtime_role',
      ['DATABASE_URL'],
      'DATABASE_URL must use a non-owner application runtime role'
    );
  }
}

export type DatabaseRuntimeConfig = {
  runtimeUrl: string;
  runtimeRole: string;
  connectTimeoutSeconds: number;
  usesPreparedStatements: false;
};

function optionalBoundedInteger(
  environment: EnvironmentSource,
  variable: string,
  fallback: number,
  minimum: number,
  maximum: number
) {
  const raw = environment[variable]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new EnvironmentConfigurationError(
      'invalid_environment_variable',
      [variable],
      `${variable} must be an integer between ${minimum} and ${maximum}`
    );
  }
  return value;
}

export function loadDatabaseRuntimeConfig(
  environment: EnvironmentSource
): DatabaseRuntimeConfig {
  const runtime = postgresUrl(environment, 'DATABASE_URL');
  if (isProduction(environment)) {
    rejectOwnerLikeRuntimeUser(runtime);
    const migrationValue = environment.MIGRATION_DATABASE_URL?.trim();
    if (migrationValue && migrationValue === runtime.toString()) {
      throw new EnvironmentConfigurationError(
        'shared_runtime_migration_database_url',
        ['DATABASE_URL', 'MIGRATION_DATABASE_URL'],
        'Production runtime and migration database URLs must be distinct'
      );
    }
  }
  return {
    runtimeUrl: runtime.toString(),
    runtimeRole: decodeURIComponent(runtime.username),
    connectTimeoutSeconds: optionalBoundedInteger(
      environment,
      'DATABASE_CONNECT_TIMEOUT_SECONDS',
      8,
      1,
      30
    ),
    usesPreparedStatements: false,
  };
}

export function loadMigrationDatabaseConfig(
  environment: EnvironmentSource
): { migrationUrl: string; migrationRole: string } {
  const variable = environment.MIGRATION_DATABASE_URL?.trim()
    ? 'MIGRATION_DATABASE_URL'
    : 'DATABASE_URL';
  if (isProduction(environment) && variable !== 'MIGRATION_DATABASE_URL') {
    throw new EnvironmentConfigurationError(
      'missing_migration_database_url',
      ['MIGRATION_DATABASE_URL'],
      'Production migrations require a dedicated MIGRATION_DATABASE_URL'
    );
  }
  const migration = postgresUrl(environment, variable);
  return {
    migrationUrl: migration.toString(),
    migrationRole: decodeURIComponent(migration.username),
  };
}

export function loadJobRunnerConfig(
  environment: EnvironmentSource
): { secret: string } {
  return { secret: strongSecret(environment, 'JOB_RUNNER_SECRET') };
}

const hostnameSchema = z
  .string()
  .min(1)
  .max(253)
  .refine(
    (value) =>
      value === 'localhost'
      || (value.includes('.')
        && !value.includes('://')
        && !value.includes('/')
        && !value.includes(':')
        && !value.includes('*')
        && /^[a-z0-9.-]+$/.test(value)
        && value.split('.').every((label) =>
          /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)
        )),
    { message: 'must be an exact hostname without a scheme, port, path, or wildcard' }
  );

export function loadAllowedProviderHosts(
  environment: EnvironmentSource,
  providerEnvironment: 'uat' | 'production'
): ReadonlySet<string> {
  const variable =
    providerEnvironment === 'production'
      ? 'MCARDS_PRODUCTION_ALLOWED_API_HOSTS'
      : 'MCARDS_UAT_ALLOWED_API_HOSTS';
  const fallback =
    providerEnvironment === 'production'
      ? 'mcards.com'
      : 'staging-us.mcards.com,uat-us.mcards.com';
  const values = (environment[variable]?.trim() || fallback)
    .split(',')
    .map((host) => host.trim().toLowerCase());

  if (
    values.some((host) => !hostnameSchema.safeParse(host).success)
    || new Set(values).size !== values.length
  ) {
    throw new EnvironmentConfigurationError(
      'invalid_provider_host_allowlist',
      [variable],
      `${variable} must contain unique exact DNS hostnames`
    );
  }
  return new Set(values);
}

export type ApplicationRuntimeConfig = {
  database: DatabaseRuntimeConfig;
  jobRunner: { secret: string };
  betterAuthSecret: string;
  providerHosts: {
    uat: ReadonlySet<string>;
    production: ReadonlySet<string>;
  };
};

/**
 * Validate process-wide invariants at server startup. Optional provider
 * credentials are deliberately not required here because gated capabilities
 * must be able to remain disabled.
 */
export function loadApplicationRuntimeConfig(
  environment: EnvironmentSource
): ApplicationRuntimeConfig {
  if (isProduction(environment) && environment.AUTH_BYPASS_ENABLED === 'true') {
    throw new EnvironmentConfigurationError(
      'production_auth_bypass_forbidden',
      ['AUTH_BYPASS_ENABLED'],
      'Authentication bypass cannot be enabled in production'
    );
  }
  return {
    database: loadDatabaseRuntimeConfig(environment),
    jobRunner: loadJobRunnerConfig(environment),
    betterAuthSecret: strongSecret(environment, 'BETTER_AUTH_SECRET'),
    providerHosts: {
      uat: loadAllowedProviderHosts(environment, 'uat'),
      production: loadAllowedProviderHosts(environment, 'production'),
    },
  };
}

export type SafeEnvironmentSummary = {
  nodeEnvironment: string;
  databaseConfigured: boolean;
  dedicatedMigrationConnection: boolean;
  jobRunnerConfigured: boolean;
  authBypassRequested: boolean;
};

export function safeEnvironmentSummary(
  environment: EnvironmentSource
): SafeEnvironmentSummary {
  return {
    nodeEnvironment: environment.NODE_ENV ?? 'development',
    databaseConfigured: Boolean(environment.DATABASE_URL?.trim()),
    dedicatedMigrationConnection: Boolean(
      environment.MIGRATION_DATABASE_URL?.trim()
    ),
    jobRunnerConfigured: Boolean(environment.JOB_RUNNER_SECRET?.trim()),
    authBypassRequested: environment.AUTH_BYPASS_ENABLED === 'true',
  };
}
