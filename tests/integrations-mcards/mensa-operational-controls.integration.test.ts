import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  decideSupportElevation,
  requestSupportElevation,
} from '../../modules/identity-access';
import {
  changeCardStatus,
  executeProviderWebhookCommand,
  requestCurrencyRestrictionIntent,
  requestRoundUpIntent,
  updateCardholderProfile,
  MCardsProviderError,
  type MCardsProviderPorts,
  type ProviderRequestEvidence,
} from '../../modules/integrations-mcards';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  partner: 'a8500000-0000-4000-8000-000000000001',
  distributor: 'd8500000-0000-4000-8000-000000000001',
  owner: 'c8500000-0000-4000-8000-000000000001',
  platformAdmin: 'c8500000-0000-4000-8000-000000000002',
  platformSupport: 'c8500000-0000-4000-8000-000000000003',
  connection: '68500000-0000-4000-8000-000000000001',
  mappingSet: '68500000-0000-4000-8000-000000000002',
  distributorExternal: '68500000-0000-4000-8000-000000000003',
  program: '68500000-0000-4000-8000-000000000004',
  currency: '68500000-0000-4000-8000-000000000005',
  cardholder: '68500000-0000-4000-8000-000000000006',
  card: '68500000-0000-4000-8000-000000000007',
  webhook: '68500000-0000-4000-8000-000000000008',
};

let client: Awaited<ReturnType<typeof createMigratedTestDatabase>>['client'];
let database: Database;

beforeAll(async () => {
  const migrated = await createMigratedTestDatabase();
  client = migrated.client;
  database = migrated.database as unknown as Database;
  await syncSystemAuthorizationCatalog(database);
  await client.exec(`
    insert into identity.users (id, email, identity_status)
    values
      ('${id.owner}', 'mensa-controls-owner@example.test', 'active'),
      ('${id.platformAdmin}', 'mensa-controls-platform@example.test', 'active'),
      ('${id.platformSupport}', 'mensa-controls-support@example.test', 'active');

    insert into app.organizations (id, type, name, slug)
    values
      ('${id.partner}', 'partner', 'Controls Agency', 'controls-agency'),
      ('${id.distributor}', 'distributor', 'Controls Distributor', 'controls-distributor');

    insert into app.organization_relationships (
      id, type, parent_organization_id, child_organization_id, status, valid_from
    ) values (
      'e8500000-0000-4000-8000-000000000001', 'governs',
      '${id.partner}', '${id.distributor}', 'active', '2026-01-01'
    );

    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values (
      'b8500000-0000-4000-8000-000000000001',
      '${id.owner}', '${id.distributor}', 'active', '2026-01-01'
    );
    insert into app.membership_roles (membership_id, role_template_id)
    values (
      'b8500000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001'
    );
    insert into app.membership_access_scopes (membership_id, scope_type)
    values (
      'b8500000-0000-4000-8000-000000000001', 'organization_only'
    );

    insert into app.platform_memberships (id, user_id, status, valid_from)
    values
      (
        'f8500000-0000-4000-8000-000000000001',
        '${id.platformAdmin}', 'active', '2026-01-01'
      ),
      (
        'f8500000-0000-4000-8000-000000000002',
        '${id.platformSupport}', 'active', '2026-01-01'
      );
    insert into app.platform_membership_roles (
      platform_membership_id, role_template_id
    ) values
      (
        'f8500000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000001'
      ),
      (
        'f8500000-0000-4000-8000-000000000002',
        '10000000-0000-4000-8000-000000000002'
      );

    insert into internal.external_connections (
      id, environment, name, status, api_base_url, credential_reference,
      capabilities, health_status, created_by_user_id, updated_by_user_id
    ) values (
      '${id.connection}', 'uat', 'Mensa controls UAT', 'active',
      'https://staging-us.mcards.com', 'env:MCARDS_MENSA_CONTROLS_TOKEN',
      '["distributors.read","distributors.cardholders.write","webhooks.read","webhooks.write"]',
      'healthy', '${id.platformAdmin}', '${id.platformAdmin}'
    );
    insert into internal.mcards_mapping_sets (
      id, distributor_organization_id, connection_id, version, status,
      association_confirmed, confirmed_by_user_id, confirmed_at,
      last_validated_at, last_validation_attempt_at, last_validation_success_at,
      activated_by_user_id, activated_at, created_by_user_id, updated_by_user_id
    ) values (
      '${id.mappingSet}', '${id.distributor}', '${id.connection}', 1, 'draft',
      true, '${id.platformAdmin}', now(), now(), now(), now(),
      null, null, '${id.platformAdmin}', '${id.platformAdmin}'
    );
    insert into internal.external_mappings (
      id, mapping_set_id, resource_type, external_id, is_primary,
      created_by_user_id, updated_by_user_id
    ) values
      (
        '68500000-0000-4000-8000-000000000011',
        '${id.mappingSet}', 'distributor', '${id.distributorExternal}', false,
        '${id.platformAdmin}', '${id.platformAdmin}'
      ),
      (
        '68500000-0000-4000-8000-000000000012',
        '${id.mappingSet}', 'distributor_card', '${id.program}', true,
        '${id.platformAdmin}', '${id.platformAdmin}'
      ),
      (
        '68500000-0000-4000-8000-000000000013',
        '${id.mappingSet}', 'currency', '${id.currency}', false,
        '${id.platformAdmin}', '${id.platformAdmin}'
      );
    update internal.mcards_mapping_sets
       set status = 'active',
           activated_by_user_id = '${id.platformAdmin}',
           activated_at = now(),
           updated_at = now(),
           updated_by_user_id = '${id.platformAdmin}'
     where id = '${id.mappingSet}';
  `);
  const elevation = await requestSupportElevation(database, {
    userId: id.platformSupport,
    organizationId: id.distributor,
    profile: 'user_support',
    reason: 'Mensa test support needs time-bounded cardholder control access.',
    durationMinutes: 60,
    idempotencyKey: '98500000-0000-4000-8000-000000000090',
    requestId: 'mensa-support-elevation-request',
  });
  await decideSupportElevation(database, {
    userId: id.platformAdmin,
    elevationRequestId: elevation.requestId,
    action: 'approve',
    reason: 'Approved for the bounded M05 operational test.',
    idempotencyKey: '98500000-0000-4000-8000-000000000091',
    requestId: 'mensa-support-elevation-approve',
  });
}, 30_000);

afterAll(async () => {
  await client.close();
});

describe('M05 platform/support cardholder controls', () => {
  it('allows an explicitly elevated platform-support actor', async () => {
    const provider = fakeOperationalProvider();
    const result = await updateCardholderProfile(
      database,
      {
        userId: id.platformSupport,
        distributorOrganizationId: id.distributor,
        cardholderId: id.cardholder,
        patch: { last_name: 'Supported' },
        idempotencyKey: '98500000-0000-4000-8000-000000000092',
        requestId: 'mensa-profile-elevated-support',
      },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(result).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'matched',
    });
    expect(provider.writeCount()).toBe(1);
  });

  it('keeps direct Distributor roles out and stores no raw profile PII', async () => {
    const provider = fakeOperationalProvider();
    await expect(
      updateCardholderProfile(
        database,
        {
          userId: id.owner,
          distributorOrganizationId: id.distributor,
          cardholderId: id.cardholder,
          patch: { email: 'not-authorized@example.test' },
          idempotencyKey: '98500000-0000-4000-8000-000000000001',
          requestId: 'mensa-profile-direct-denied',
        },
        { ports: provider.ports, flagEnabled: () => true }
      )
    ).rejects.toThrow();
    expect(provider.writeCount()).toBe(0);

    const input = {
      userId: id.platformAdmin,
      distributorOrganizationId: id.distributor,
      cardholderId: id.cardholder,
      patch: {
        first_name: 'Updated',
        email: 'updated.person@example.test',
      },
      idempotencyKey: '98500000-0000-4000-8000-000000000002',
      requestId: 'mensa-profile-platform',
    };
    const result = await updateCardholderProfile(database, input, {
      ports: provider.ports,
      flagEnabled: () => true,
    });
    expect(result).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'matched',
    });
    const replay = await updateCardholderProfile(
      database,
      { ...input, requestId: 'mensa-profile-replay' },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(replay).toEqual(result);
    expect(provider.writeCount()).toBe(1);

    const stored = await client.query<{
      safe_input: Record<string, unknown>;
      safe_readback: Record<string, unknown>;
    }>(`
      select safe_input, safe_readback
        from internal.provider_command_intents
       where id = '${result.commandId}'
    `);
    const serialized = JSON.stringify(stored.rows[0]);
    expect(serialized).not.toContain('updated.person@example.test');
    expect(serialized).not.toContain('"Updated"');
    expect(serialized).toContain('requestedFingerprints');
  });

  it('rejects cross-card substitution and reconciles confirmed card status once', async () => {
    const provider = fakeOperationalProvider();
    await expect(
      changeCardStatus(
        database,
        {
          userId: id.platformAdmin,
          distributorOrganizationId: id.distributor,
          cardholderId: id.cardholder,
          cardId: '98500000-0000-4000-8000-000000000099',
          action: 'disable',
          confirmed: true,
          reason: 'Support verified the cardholder request.',
          idempotencyKey: '98500000-0000-4000-8000-000000000003',
          requestId: 'mensa-card-substitution',
        },
        { ports: provider.ports, flagEnabled: () => true }
      )
    ).rejects.toMatchObject({ code: 'provider_command_mapping_mismatch' });
    expect(provider.writeCount()).toBe(0);

    const result = await changeCardStatus(
      database,
      {
        userId: id.platformAdmin,
        distributorOrganizationId: id.distributor,
        cardholderId: id.cardholder,
        cardId: id.card,
        action: 'disable',
        confirmed: true,
        reason: 'Support verified the cardholder request.',
        idempotencyKey: '98500000-0000-4000-8000-000000000004',
        requestId: 'mensa-card-disable',
      },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(result).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'matched',
    });
    expect(provider.writeCount()).toBe(1);
  });
});

describe('M05/M06 gated desired state', () => {
  it('records validated D13 and D14 intent without provider mutation', async () => {
    const currency = await requestCurrencyRestrictionIntent(database, {
      userId: id.owner,
      distributorOrganizationId: id.distributor,
      document: {
        currencyId: id.currency,
        precedenceState: 'unresolved',
        rules: [{
          restrictionType: 'mcc_restriction',
          matchFilter: 'disallow',
          value: '7995',
        }],
      },
      requestNote: 'Finance review requested before restriction publication.',
      requestId: 'mensa-restriction-intent',
    });
    expect(currency).toMatchObject({
      gateCode: 'D13',
      providerDispatchAvailable: false,
    });

    const provider = fakeOperationalProvider();
    const roundUp = await requestRoundUpIntent(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        document: {
          scope: 'program',
          distributorCardId: id.program,
          desired: { enabled: true },
          accountingPolicyState: 'unresolved',
        },
        requestNote: 'Finance review requested before round-up publication.',
        requestId: 'mensa-roundup-intent',
      },
      { ports: provider.ports }
    );
    expect(roundUp).toMatchObject({
      gateCode: 'D14',
      providerDispatchAvailable: false,
    });
    expect(provider.writeCount()).toBe(0);
  });
});

describe('M06 webhook desired state', () => {
  it('validates supported events, dispatches once, and never persists secrets', async () => {
    const provider = fakeOperationalProvider();
    const input = {
      userId: id.platformAdmin,
      connectionId: id.connection,
      action: 'create' as const,
      desiredState: {
        webhookUrl: 'https://events.example.test/mcards',
        webhookName: 'Mensa transaction events',
        originatorIdentifier: 'mensa-test',
        status: 'inactive' as const,
        eventType: 'transaction',
        basicAuthUsername: 'mensa-webhook',
        basicAuthSecretReference: 'env:MCARDS_WEBHOOK_TEST_BASIC',
        hmacSecretReference: 'env:MCARDS_WEBHOOK_TEST_HMAC',
      },
      idempotencyKey: '98500000-0000-4000-8000-000000000005',
      requestId: 'mensa-webhook-create',
    };
    const dependencies = {
      ports: provider.ports,
      flagEnabled: () => true,
      secretResolver: {
        async resolve(reference: string) {
          return reference.endsWith('BASIC')
            ? 'raw-basic-secret-value'
            : 'raw-hmac-secret-value';
        },
      },
    };
    const result = await executeProviderWebhookCommand(
      database,
      input,
      dependencies
    );
    expect(result).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'matched',
    });
    const replay = await executeProviderWebhookCommand(
      database,
      { ...input, requestId: 'mensa-webhook-replay' },
      dependencies
    );
    expect(replay).toMatchObject({
      commandId: result.commandId,
      status: 'succeeded',
      reconciliationStatus: 'matched',
    });
    expect(provider.webhookWriteCount()).toBe(1);

    const stored = await client.query<{
      safe_input: Record<string, unknown>;
      safe_provider_result: Record<string, unknown>;
      document: Record<string, unknown>;
    }>(`
      select command.safe_input, command.safe_provider_result, version.document
        from internal.provider_command_intents command
        join internal.provider_webhook_versions version
          on version.id = command.provider_webhook_version_id
       where command.id = '${result.commandId}'
    `);
    const serialized = JSON.stringify(stored.rows[0]);
    expect(serialized).not.toContain('raw-basic-secret-value');
    expect(serialized).not.toContain('raw-hmac-secret-value');
    expect(serialized).toContain('MCARDS_WEBHOOK_TEST_BASIC');

    const updated = await executeProviderWebhookCommand(
      database,
      {
        userId: id.platformAdmin,
        connectionId: id.connection,
        subscriptionId: result.subscriptionId,
        expectedRevision: 1,
        action: 'update',
        desiredState: {
          ...input.desiredState,
          status: 'active',
        },
        idempotencyKey: '98500000-0000-4000-8000-000000000006',
        requestId: 'mensa-webhook-update',
      },
      dependencies
    );
    expect(updated).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'matched',
    });
    const removed = await executeProviderWebhookCommand(
      database,
      {
        userId: id.platformAdmin,
        connectionId: id.connection,
        subscriptionId: result.subscriptionId,
        expectedRevision: 2,
        action: 'delete',
        idempotencyKey: '98500000-0000-4000-8000-000000000007',
        requestId: 'mensa-webhook-delete',
      },
      dependencies
    );
    expect(removed).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'matched',
    });
    expect(provider.webhookWriteCount()).toBe(3);
  });
});

function fakeOperationalProvider() {
  let cardholder = {
    cardholder_uuid: id.cardholder,
    first_name: 'Original',
    last_name: 'Person',
    email: 'original.person@example.test',
    phone: '+359000000000',
    status: 'active',
    cardholder_cards: [{
      cardholder_card_uuid: id.card,
      last_four: '4242',
      status: 'active' as 'active' | 'inactive' | 'disabled',
      distributor_card: {
        distributor_card_uuid: id.program,
        distributor_card_title: 'Mensa Card',
      },
    }],
  };
  let webhook: {
    webhook_uuid: string;
    webhook_url: string;
    status: string;
    webhook_name: string;
    originator_identifier: string;
    webhook_event_type: string;
  } | null = null;
  let distributorWrites = 0;
  let webhookWrites = 0;

  const evidence = (operationKey: string): ProviderRequestEvidence => ({
    operationKey,
    connectionId: id.connection,
    environment: 'uat',
    correlationId: 'mensa-controls-test',
    providerRequestId: crypto.randomUUID(),
    attemptedAt: new Date().toISOString(),
    succeededAt: new Date().toISOString(),
    attempts: 1,
    rateLimit: {
      limit: null,
      remaining: null,
      resetAt: null,
      retryAfterSeconds: null,
    },
  });

  const ports = {
    distributors: {
      family: 'distributors',
      async read(operation: { key: string }) {
        return { data: structuredClone(cardholder), evidence: evidence(operation.key) };
      },
      async write(
        operation: { key: string },
        input: { request: Record<string, unknown> }
      ) {
        distributorWrites += 1;
        if (operation.key.includes('cardholders') && operation.key.includes('patch')) {
          const patch = input.request.cardholder as Record<string, unknown>;
          cardholder = { ...cardholder, ...patch };
          return { data: structuredClone(cardholder), evidence: evidence(operation.key) };
        }
        const disabled = operation.key.endsWith('.disable');
        cardholder.cardholder_cards[0]!.status = disabled ? 'disabled' : 'active';
        return {
          data: {
            uuid: id.card,
            status: disabled ? 'inactive' : 'active',
            disabled,
          },
          evidence: evidence(operation.key),
        };
      },
    },
    webhooks: {
      family: 'webhooks',
      async read(operation: { key: string }) {
        if (operation.key.includes('supported.event.types')) {
          return {
            data: { supported_event_types: ['transaction', 'location'] },
            evidence: evidence(operation.key),
          };
        }
        if (!webhook) {
          throw new MCardsProviderError({
            code: 'provider_not_found',
            statusCode: 404,
            retryable: false,
            message: 'Webhook not found',
            evidence: evidence(operation.key),
          });
        }
        return {
          data: { webhook: structuredClone(webhook) },
          evidence: evidence(operation.key),
        };
      },
      async write(
        operation: { key: string },
        input: { request: Record<string, unknown> }
      ) {
        webhookWrites += 1;
        if (operation.key.includes('delete')) {
          const deleted = {
            ...(webhook ?? {
              webhook_uuid: id.webhook,
              webhook_url: 'https://events.example.test/mcards',
              webhook_name: 'Mensa transaction events',
              originator_identifier: 'mensa-test',
              webhook_event_type: 'transaction',
            }),
            status: 'deleted',
          };
          webhook = null;
          return { data: deleted, evidence: evidence(operation.key) };
        }
        const request = input.request;
        webhook = {
          webhook_uuid: id.webhook,
          webhook_url: String(request.webhook_url),
          status: String(request.status),
          webhook_name: String(request.webhook_name),
          originator_identifier: String(request.originator_identifier),
          webhook_event_type: String(request.webhook_event_type),
        };
        return { data: structuredClone(webhook), evidence: evidence(operation.key) };
      },
    },
  } as unknown as MCardsProviderPorts;
  return {
    ports,
    writeCount: () => distributorWrites,
    webhookWriteCount: () => webhookWrites,
  };
}
