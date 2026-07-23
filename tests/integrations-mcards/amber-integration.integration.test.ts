import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  checkMCardsConnectionHealth,
  createMCardsConnection,
  createMCardsMappingSet,
  createProviderWorkItem,
  evaluateDistributorLaunchReadiness,
  goLiveDistributor,
  loadPlatformMCardsManagement,
  setMCardsConnectionStatus,
  transitionProviderWorkItem,
  validateMCardsMappingSet,
} from '../../modules/integrations-mcards';
import type { MCardsMappingProbe } from '../../modules/integrations-mcards/infrastructure/http/mapping-probe';
import {
  RequestAccessDeniedError,
} from '../../modules/identity-access/domain/authorization';
import { resolveRequestContext } from '../../modules/identity-access/application/request-context';
import {
  loadPlatformJobDiagnostics,
  manuallyRetryPlatformJob,
  recoverPlatformStuckJobs,
} from '../../modules/platform-operations';
import {
  claimOutboxJobs,
  completeOutboxJob,
  enqueueOutboxJob,
} from '../../platform/jobs';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  partner: 'a6000000-0000-4000-8000-000000000001',
  distributor: 'd6000000-0000-4000-8000-000000000001',
  owner: 'c6000000-0000-4000-8000-000000000001',
  platformAdmin: 'c6000000-0000-4000-8000-000000000002',
  outsider: 'c6000000-0000-4000-8000-000000000003',
  distributorExternal: '66000000-0000-4000-8000-000000000001',
  cardExternal: '66000000-0000-4000-8000-000000000002',
};

let client: Awaited<ReturnType<typeof createMigratedTestDatabase>>['client'];
let database: Database;

beforeAll(async () => {
  const testDatabase = await createMigratedTestDatabase();
  client = testDatabase.client;
  database = testDatabase.database as unknown as Database;
  await syncSystemAuthorizationCatalog(database);
  await client.exec(`
    insert into identity.users (id, email, identity_status)
    values
      ('${id.owner}', 'mapping-owner@example.test', 'active'),
      ('${id.platformAdmin}', 'mapping-platform@example.test', 'active'),
      ('${id.outsider}', 'mapping-outsider@example.test', 'active');

    insert into app.organizations (id, type, name, slug)
    values
      ('${id.partner}', 'partner', 'Mapping Agency', 'mapping-agency'),
      ('${id.distributor}', 'distributor', 'Mapped Distributor', 'mapped-distributor');

    insert into app.organization_relationships (
      id, type, parent_organization_id, child_organization_id, status, valid_from
    ) values (
      'e6000000-0000-4000-8000-000000000001', 'governs',
      '${id.partner}', '${id.distributor}', 'active', '2026-01-01'
    );

    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values (
      'b6000000-0000-4000-8000-000000000001',
      '${id.owner}', '${id.distributor}', 'active', '2026-01-01'
    );
    insert into app.membership_roles (membership_id, role_template_id)
    values (
      'b6000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001'
    );
    insert into app.membership_access_scopes (membership_id, scope_type)
    values ('b6000000-0000-4000-8000-000000000001', 'organization_only');

    insert into app.platform_memberships (id, user_id, status, valid_from)
    values (
      'f6000000-0000-4000-8000-000000000001',
      '${id.platformAdmin}', 'active', '2026-01-01'
    );
    insert into app.platform_membership_roles (
      platform_membership_id, role_template_id
    ) values (
      'f6000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001'
    );
  `);
});

afterAll(async () => {
  await client.close();
});

afterEach(() => {
  delete process.env.MCARDS_AMBER_TEST_TOKEN;
  vi.unstubAllGlobals();
});

describe('A06 connection, mapping, launch, and job operations', () => {
  it('keeps provider mapping explicit without granting local access', async () => {
    process.env.MCARDS_AMBER_TEST_TOKEN = 'Bearer amber-test';
    await expect(
      createMCardsConnection(database, {
        userId: id.platformAdmin,
        environment: 'production',
        name: 'Wrong environment',
        apiBaseUrl: 'https://staging-us.mcards.com',
        credentialReference: 'env:MCARDS_AMBER_TEST_TOKEN',
        idempotencyKey: '76000000-0000-4000-8000-000000000001',
        requestId: 'wrong-environment',
      })
    ).rejects.toThrow(/not approved/i);

    const connection = await createMCardsConnection(database, {
      userId: id.platformAdmin,
      environment: 'uat',
      name: 'Amber UAT',
      apiBaseUrl: 'https://staging-us.mcards.com',
      credentialReference: 'env:MCARDS_AMBER_TEST_TOKEN',
      idempotencyKey: '76000000-0000-4000-8000-000000000002',
      requestId: 'connection-create',
    });
    const redactedModel = await loadPlatformMCardsManagement(database, {
      userId: id.platformAdmin,
      requestId: 'connection-redaction',
    });
    expect(JSON.stringify(redactedModel)).not.toContain(
      'env:MCARDS_AMBER_TEST_TOKEN'
    );
    expect(JSON.stringify(redactedModel)).not.toContain('Bearer amber-test');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          distributors: [],
          pagination: { page: 1, per_page: 1, count: 0, total_count: 0 },
        })
      )
    );
    const health = await checkMCardsConnectionHealth(database, {
      userId: id.platformAdmin,
      connectionId: connection.connectionId,
      idempotencyKey: '76000000-0000-4000-8000-000000000003',
      requestId: 'connection-health',
    });
    expect(health.healthStatus).toBe('healthy');
    await setMCardsConnectionStatus(database, {
      userId: id.platformAdmin,
      connectionId: connection.connectionId,
      status: 'active',
      idempotencyKey: '76000000-0000-4000-8000-000000000004',
      requestId: 'connection-enable',
    });

    const mapping = await createMCardsMappingSet(database, {
      userId: id.platformAdmin,
      distributorOrganizationId: id.distributor,
      connectionId: connection.connectionId,
      associationConfirmed: true,
      resources: [
        {
          resourceType: 'distributor',
          externalId: id.distributorExternal,
        },
        {
          resourceType: 'distributor_card',
          externalId: id.cardExternal,
          isPrimary: true,
        },
      ],
      idempotencyKey: '76000000-0000-4000-8000-000000000005',
      requestId: 'mapping-create',
    });
    const successfulProbe: MCardsMappingProbe = async (input) => ({
      resourceType: input.resourceType,
      externalId: input.externalId,
      ok: true,
      statusCode: 200,
      requestId: 'provider-correlation',
      errorCode: null,
      errorCategory: null,
      operatorGuidance: null,
    });
    await validateMCardsMappingSet(
      database,
      {
        userId: id.platformAdmin,
        mappingSetId: mapping.mappingSetId,
        requestId: 'mapping-validate',
      },
      successfulProbe
    );

    await expect(
      resolveRequestContext(database, {
        userId: id.outsider,
        selectedOrganizationId: id.distributor,
      })
    ).rejects.toBeInstanceOf(RequestAccessDeniedError);

    const work = await createProviderWorkItem(database, {
      userId: id.platformAdmin,
      distributorOrganizationId: id.distributor,
      connectionId: connection.connectionId,
      resourceType: 'currency',
      requestedLabel: 'Create loyalty currency in provider console',
      safeInstructions: 'Return the provider UUID and ticket reference.',
      idempotencyKey: '76000000-0000-4000-8000-000000000006',
      requestId: 'provider-work-create',
    });
    const blocked = await evaluateDistributorLaunchReadiness(database, {
      userId: id.platformAdmin,
      distributorOrganizationId: id.distributor,
      mappingSetId: mapping.mappingSetId,
      requestId: 'readiness-blocked',
    });
    expect(blocked.ready).toBe(false);
    expect(
      blocked.checks.find(({ key }) => key === 'provider_work_complete')
    ).toMatchObject({ passed: false });

    await transitionProviderWorkItem(database, {
      userId: id.platformAdmin,
      workItemId: work.workItemId,
      status: 'completed',
      providerExternalId: '66000000-0000-4000-8000-000000000003',
      evidenceReference: 'ticket:MCARDS-1234',
      idempotencyKey: '76000000-0000-4000-8000-000000000007',
      requestId: 'provider-work-complete',
    });
    const ready = await evaluateDistributorLaunchReadiness(database, {
      userId: id.platformAdmin,
      distributorOrganizationId: id.distributor,
      mappingSetId: mapping.mappingSetId,
      requestId: 'readiness-ready',
    });
    expect(ready.ready).toBe(true);

    await client.exec(`
      update internal.mcards_mapping_sets
         set last_validated_at = current_timestamp - interval '1 hour'
       where id = '${mapping.mappingSetId}'
    `);
    await expect(
      goLiveDistributor(database, {
        userId: id.platformAdmin,
        distributorOrganizationId: id.distributor,
        mappingSetId: mapping.mappingSetId,
        idempotencyKey: '76000000-0000-4000-8000-000000000008',
        requestId: 'stale-go-live',
      })
    ).rejects.toThrow(/mapping_validation_current/);
    await setMCardsConnectionStatus(database, {
      userId: id.platformAdmin,
      connectionId: connection.connectionId,
      status: 'disabled',
      idempotencyKey: '76000000-0000-4000-8000-000000000011',
      requestId: 'connection-disable',
    });
    await expect(
      validateMCardsMappingSet(
        database,
        {
          userId: id.platformAdmin,
          mappingSetId: mapping.mappingSetId,
          requestId: 'disabled-validation',
        },
        successfulProbe
      )
    ).rejects.toThrow(/active mCards connection/i);
  });

  it('leases once, dead-letters non-retryable work, and supports audited recovery', async () => {
    const queued = await enqueueOutboxJob(database, {
      type: 'mcards.test.dispatch',
      schemaVersion: 1,
      aggregateType: 'mapping',
      aggregateId: id.distributor,
      payload: { safe: true },
      idempotencyKey: 'mcards:a06:job:one',
      maxAttempts: 2,
    });
    const duplicate = await enqueueOutboxJob(database, {
      type: 'mcards.test.dispatch',
      schemaVersion: 1,
      aggregateType: 'mapping',
      aggregateId: id.distributor,
      payload: { safe: true },
      idempotencyKey: 'mcards:a06:job:one',
      maxAttempts: 2,
    });
    expect(duplicate.id).toBe(queued.id);

    const firstClaim = await claimOutboxJobs(database, {
      workerId: 'worker-a',
      types: ['mcards.test.dispatch'],
    });
    expect(firstClaim).toHaveLength(1);
    await expect(
      claimOutboxJobs(database, {
        workerId: 'worker-b',
        types: ['mcards.test.dispatch'],
      })
    ).resolves.toHaveLength(0);
    await completeOutboxJob(database, firstClaim[0]!, {
      outcome: 'failed',
      errorCode: 'invalid_payload',
      retryable: false,
    });

    let diagnostics = await loadPlatformJobDiagnostics(database, {
      userId: id.platformAdmin,
      requestId: 'jobs-read',
    });
    expect(diagnostics.find(({ id: jobId }) => jobId === queued.id)).toMatchObject(
      {
        status: 'dead_letter',
        attemptCount: 1,
      }
    );
    await manuallyRetryPlatformJob(database, {
      userId: id.platformAdmin,
      jobId: queued.id,
      additionalAttempts: 2,
      reason: 'Payload source was corrected and verified.',
      idempotencyKey: '76000000-0000-4000-8000-000000000009',
      requestId: 'job-manual-retry',
    });
    const secondClaim = await claimOutboxJobs(database, {
      workerId: 'worker-c',
      types: ['mcards.test.dispatch'],
      leaseSeconds: 10,
    });
    expect(secondClaim).toHaveLength(1);
    await client.exec(`
      update internal.outbox_jobs
         set lease_expires_at = current_timestamp - interval '1 second'
       where id = '${queued.id}'
    `);
    const recovered = await recoverPlatformStuckJobs(database, {
      userId: id.platformAdmin,
      reason: 'The worker lease expired and no process owns it.',
      idempotencyKey: '76000000-0000-4000-8000-000000000010',
      requestId: 'job-stuck-recovery',
    });
    expect(recovered).toMatchObject({
      recovered: 1,
      retried: 1,
      deadLettered: 0,
    });
    diagnostics = await loadPlatformJobDiagnostics(database, {
      userId: id.platformAdmin,
      requestId: 'jobs-read-after-recovery',
    });
    expect(diagnostics.find(({ id: jobId }) => jobId === queued.id)).toMatchObject(
      {
        status: 'pending',
        manualRetryCount: 1,
      }
    );

    const retryable = await enqueueOutboxJob(database, {
      type: 'mcards.test.retryable',
      schemaVersion: 1,
      aggregateType: 'mapping',
      aggregateId: 'retryable',
      idempotencyKey: 'mcards:a06:job:retryable',
      maxAttempts: 2,
    });
    const retryableFirst = await claimOutboxJobs(database, {
      workerId: 'worker-d',
      types: ['mcards.test.retryable'],
    });
    await completeOutboxJob(database, retryableFirst[0]!, {
      outcome: 'failed',
      errorCode: 'provider_unavailable',
    });
    await client.exec(`
      update internal.outbox_jobs
         set available_at = current_timestamp - interval '1 second'
       where id = '${retryable.id}'
    `);
    const retryableSecond = await claimOutboxJobs(database, {
      workerId: 'worker-e',
      types: ['mcards.test.retryable'],
    });
    await completeOutboxJob(database, retryableSecond[0]!, {
      outcome: 'failed',
      errorCode: 'provider_unavailable',
    });
    diagnostics = await loadPlatformJobDiagnostics(database, {
      userId: id.platformAdmin,
      requestId: 'jobs-read-retry-exhausted',
    });
    expect(
      diagnostics.find(({ id: jobId }) => jobId === retryable.id)
    ).toMatchObject({
      status: 'dead_letter',
      attemptCount: 2,
      lastErrorCode: 'provider_unavailable',
    });
  });
});
