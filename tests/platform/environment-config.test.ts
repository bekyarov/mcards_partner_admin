import { describe, expect, it } from 'vitest';
import {
  EnvironmentConfigurationError,
  loadAllowedProviderHosts,
  loadApplicationRuntimeConfig,
  loadDatabaseRuntimeConfig,
  loadJobRunnerConfig,
  loadMigrationDatabaseConfig,
  safeEnvironmentSummary,
} from '../../platform/config/environment';

const runtimeUrl =
  'postgresql://app_runtime:password@database.example.test:5432/app';
const migrationUrl =
  'postgresql://app_migrator:password@database.example.test:5432/app';

describe('server environment configuration', () => {
  it('loads separated database roles without exposing credentials', () => {
    expect(
      loadDatabaseRuntimeConfig({
        NODE_ENV: 'production',
        DATABASE_URL: runtimeUrl,
        MIGRATION_DATABASE_URL: migrationUrl,
      })
    ).toEqual({
      runtimeUrl,
      runtimeRole: 'app_runtime',
      connectTimeoutSeconds: 8,
      usesPreparedStatements: false,
    });
    expect(
      loadMigrationDatabaseConfig({
        NODE_ENV: 'production',
        DATABASE_URL: runtimeUrl,
        MIGRATION_DATABASE_URL: migrationUrl,
      })
    ).toEqual({
      migrationUrl,
      migrationRole: 'app_migrator',
    });
  });

  it('bounds the runtime database connection timeout', () => {
    expect(
      loadDatabaseRuntimeConfig({
        DATABASE_URL: runtimeUrl,
        DATABASE_CONNECT_TIMEOUT_SECONDS: '5',
      }).connectTimeoutSeconds
    ).toBe(5);
    for (const value of ['0', '31', '1.5', 'slow']) {
      expect(() =>
        loadDatabaseRuntimeConfig({
          DATABASE_URL: runtimeUrl,
          DATABASE_CONNECT_TIMEOUT_SECONDS: value,
        })
      ).toThrowError(
        expect.objectContaining<Partial<EnvironmentConfigurationError>>({
          code: 'invalid_environment_variable',
        })
      );
    }
  });

  it('rejects owner-like production runtime roles', () => {
    expect(() =>
      loadDatabaseRuntimeConfig({
        NODE_ENV: 'production',
        DATABASE_URL:
          'postgresql://postgres:password@database.example.test:5432/app',
        MIGRATION_DATABASE_URL: migrationUrl,
      })
    ).toThrowError(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'unsafe_database_runtime_role',
      })
    );
  });

  it('requires a separate production migration connection', () => {
    expect(() =>
      loadMigrationDatabaseConfig({
        NODE_ENV: 'production',
        DATABASE_URL: runtimeUrl,
      })
    ).toThrowError(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'missing_migration_database_url',
      })
    );
    expect(() =>
      loadDatabaseRuntimeConfig({
        NODE_ENV: 'production',
        DATABASE_URL: runtimeUrl,
        MIGRATION_DATABASE_URL: runtimeUrl,
      })
    ).toThrowError(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'shared_runtime_migration_database_url',
      })
    );
  });

  it('requires a strong production job-runner secret', () => {
    expect(() =>
      loadJobRunnerConfig({
        NODE_ENV: 'production',
        JOB_RUNNER_SECRET: 'too-short',
      })
    ).toThrowError(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'weak_server_secret',
      })
    );
    expect(
      loadJobRunnerConfig({
        NODE_ENV: 'production',
        JOB_RUNNER_SECRET: 'a'.repeat(32),
      })
    ).toEqual({ secret: 'a'.repeat(32) });
  });

  it('rejects malformed provider host allowlists', () => {
    for (const value of [
      'https://mcards.com',
      '*.mcards.com',
      'mcards.com/path',
      'mcards.com:443',
      'mcards.com,mcards.com',
    ]) {
      expect(() =>
        loadAllowedProviderHosts(
          { MCARDS_PRODUCTION_ALLOWED_API_HOSTS: value },
          'production'
        )
      ).toThrowError(
        expect.objectContaining<Partial<EnvironmentConfigurationError>>({
          code: 'invalid_provider_host_allowlist',
        })
      );
    }
  });

  it('fails closed for production auth and critical secrets', () => {
    const base = {
      NODE_ENV: 'production',
      DATABASE_URL: runtimeUrl,
      MIGRATION_DATABASE_URL: migrationUrl,
      JOB_RUNNER_SECRET: 'j'.repeat(32),
      BETTER_AUTH_SECRET: 'a'.repeat(32),
    };
    expect(() =>
      loadApplicationRuntimeConfig({
        ...base,
        AUTH_BYPASS_ENABLED: 'true',
      })
    ).toThrowError(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'production_auth_bypass_forbidden',
      })
    );
    expect(() =>
      loadApplicationRuntimeConfig({ ...base, BETTER_AUTH_SECRET: '' })
    ).toThrowError(
      expect.objectContaining<Partial<EnvironmentConfigurationError>>({
        code: 'missing_environment_variable',
      })
    );
  });

  it('returns only a redacted environment summary', () => {
    const summary = safeEnvironmentSummary({
      NODE_ENV: 'production',
      DATABASE_URL: runtimeUrl,
      MIGRATION_DATABASE_URL: migrationUrl,
      JOB_RUNNER_SECRET: 'super-secret',
    });
    expect(summary).toEqual({
      nodeEnvironment: 'production',
      databaseConfigured: true,
      dedicatedMigrationConnection: true,
      jobRunnerConfigured: true,
      authBypassRequested: false,
    });
    expect(JSON.stringify(summary)).not.toContain('password');
    expect(JSON.stringify(summary)).not.toContain('super-secret');
  });
});
