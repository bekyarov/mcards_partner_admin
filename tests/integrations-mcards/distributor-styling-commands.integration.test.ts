import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  createMCardsProviderPorts,
  createAgencyFeaturePolicyChangedHandler,
  executeDistributorFeatureCommand,
  reconcileDistributorFeatureBundle,
  loadConfigurationAssets,
  loadDistributorFeatureBundle,
  mapProviderFeatureCatalogLink,
  mensaDistributorOperations,
  publishConfigurationAsset,
  publishDistributorStyling,
  recordProviderCommandManualReconciliation,
  stageConfigurationAsset,
  type ConfigurationAssetScannerPort,
  type ConfigurationAssetStoragePort,
  type DistributorsV1Port,
  type MCardsProviderPorts,
  MCardsProviderError,
  type ProviderOperation,
  type ProviderRequestEvidence,
  type ProviderResponse,
  type ProviderWriteOperation,
} from '../../modules/integrations-mcards';
import {
  issueEntitlementGrant,
  publishConfigurationVersion,
  saveConfigurationDraft,
  setModerationPolicy,
  submitConfigurationForModeration,
} from '../../modules/program-config';
import type {
  ProviderReadInput,
  ProviderWriteInput,
} from '../../modules/integrations-mcards/application/ports/provider-read-port';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  partner: 'a8200000-0000-4000-8000-000000000001',
  distributor: 'd8200000-0000-4000-8000-000000000001',
  unentitledDistributor: 'd8200000-0000-4000-8000-000000000002',
  owner: 'c8200000-0000-4000-8000-000000000001',
  partnerOwner: 'c8200000-0000-4000-8000-000000000002',
  platformAdmin: 'c8200000-0000-4000-8000-000000000003',
  connection: '68200000-0000-4000-8000-000000000001',
  mappingSet: '68200000-0000-4000-8000-000000000002',
  mappingSetTwo: '68200000-0000-4000-8000-000000000009',
  distributorExternal: '68200000-0000-4000-8000-000000000003',
  cardExternal: '68200000-0000-4000-8000-000000000004',
  cardExternalTwo: '68200000-0000-4000-8000-000000000007',
  rewardsFeature: '68200000-0000-4000-8000-000000000011',
  walletFeature: '68200000-0000-4000-8000-000000000012',
  unentitledFeature: '68200000-0000-4000-8000-000000000013',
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
      ('${id.owner}', 'mensa-styling-owner@example.test', 'active'),
      (
        '${id.partnerOwner}',
        'mensa-styling-partner@example.test',
        'active'
      ),
      (
        '${id.platformAdmin}',
        'mensa-styling-platform@example.test',
        'active'
      );

    insert into app.organizations (id, type, name, slug)
    values
      ('${id.partner}', 'partner', 'Styling Agency', 'styling-agency'),
      ('${id.distributor}', 'distributor', 'Styled Distributor', 'styled-distributor'),
      (
        '${id.unentitledDistributor}', 'distributor',
        'Unentitled Distributor', 'unentitled-distributor'
      );

    insert into app.organization_relationships (
      id, type, parent_organization_id, child_organization_id, status, valid_from
    ) values
      (
        'e8200000-0000-4000-8000-000000000001', 'governs',
        '${id.partner}', '${id.distributor}', 'active', '2026-01-01'
      ),
      (
        'e8200000-0000-4000-8000-000000000002', 'governs',
        '${id.partner}', '${id.unentitledDistributor}', 'active', '2026-01-01'
      );

    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values
      (
        'b8200000-0000-4000-8000-000000000003',
        '${id.partnerOwner}', '${id.partner}', 'active', '2026-01-01'
      ),
      (
        'b8200000-0000-4000-8000-000000000001',
        '${id.owner}', '${id.distributor}', 'active', '2026-01-01'
      ),
      (
        'b8200000-0000-4000-8000-000000000002',
        '${id.owner}', '${id.unentitledDistributor}', 'active', '2026-01-01'
      );
    insert into app.membership_roles (membership_id, role_template_id)
    values
      (
        'b8200000-0000-4000-8000-000000000003',
        '20000000-0000-4000-8000-000000000001'
      ),
      (
        'b8200000-0000-4000-8000-000000000001',
        '30000000-0000-4000-8000-000000000001'
      ),
      (
        'b8200000-0000-4000-8000-000000000002',
        '30000000-0000-4000-8000-000000000001'
      );
    insert into app.membership_access_scopes (membership_id, scope_type)
    values
      ('b8200000-0000-4000-8000-000000000003', 'all_governed'),
      ('b8200000-0000-4000-8000-000000000001', 'organization_only'),
      ('b8200000-0000-4000-8000-000000000002', 'organization_only');

    insert into app.platform_memberships (id, user_id, status, valid_from)
    values (
      'f8200000-0000-4000-8000-000000000001',
      '${id.platformAdmin}', 'active', '2026-01-01'
    );
    insert into app.platform_membership_roles (
      platform_membership_id, role_template_id
    ) values (
      'f8200000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001'
    );

    insert into app.feature_catalog (key, name, category)
    values
      (
        'configuration.card_product',
        'Card product configuration',
        'configuration'
      ),
      (
        'configuration.currency_display',
        'Currency display configuration',
        'configuration'
      ),
      (
        'configuration.app_composition',
        'App composition configuration',
        'configuration'
      ),
      ('app.rewards', 'Rewards', 'app_feature'),
      ('app.wallet', 'Wallet', 'app_feature'),
      ('app.unentitled', 'Unentitled feature', 'app_feature')
    on conflict (key) do nothing;

    insert into internal.external_connections (
      id, environment, name, status, api_base_url, credential_reference,
      capabilities, health_status, created_by_user_id, updated_by_user_id
    ) values (
      '${id.connection}', 'uat', 'Mensa styling UAT', 'active',
      'https://staging-us.mcards.com', 'env:MCARDS_MENSA_STYLING_TOKEN',
      '["distributors.read","distributors.styling.write","distributors.features.write"]',
      'healthy', '${id.owner}', '${id.owner}'
    );
    insert into internal.mcards_mapping_sets (
      id, distributor_organization_id, connection_id, version, status,
      association_confirmed, confirmed_by_user_id, confirmed_at,
      last_validated_at, last_validation_attempt_at, last_validation_success_at,
      activated_by_user_id, activated_at, created_by_user_id, updated_by_user_id
    ) values (
      '${id.mappingSet}', '${id.distributor}', '${id.connection}', 1, 'draft',
      true, '${id.owner}', now(), now(), now(), now(),
      null, null, '${id.owner}', '${id.owner}'
    );
    insert into internal.external_mappings (
      id, mapping_set_id, resource_type, external_id, is_primary,
      created_by_user_id, updated_by_user_id
    ) values
      (
        '68200000-0000-4000-8000-000000000005',
        '${id.mappingSet}', 'distributor', '${id.distributorExternal}', false,
        '${id.owner}', '${id.owner}'
      ),
      (
        '68200000-0000-4000-8000-000000000006',
        '${id.mappingSet}', 'distributor_card', '${id.cardExternal}', true,
        '${id.owner}', '${id.owner}'
      );
    update internal.mcards_mapping_sets
       set status = 'active',
           activated_by_user_id = '${id.owner}',
           activated_at = now(),
           updated_at = now(),
           updated_by_user_id = '${id.owner}'
     where id = '${id.mappingSet}';

    insert into internal.provider_feature_catalog_links (
      connection_id, feature_key, provider_feature_external_id, status,
      created_by_user_id, updated_by_user_id
    ) values
      (
        '${id.connection}', 'app.rewards', '${id.rewardsFeature}', 'active',
        '${id.owner}', '${id.owner}'
      ),
      (
        '${id.connection}', 'app.wallet', '${id.walletFeature}', 'active',
        '${id.owner}', '${id.owner}'
      ),
      (
        '${id.connection}', 'app.unentitled',
        '${id.unentitledFeature}', 'active',
        '${id.owner}', '${id.owner}'
      );
  `);

  await setModerationPolicy(database, {
    userId: id.owner,
    organizationId: id.distributor,
    configurationKind: 'all',
    mode: 'direct',
    expectedRevision: 0,
    requestId: 'mensa-styling-direct-policy',
  });
  for (const featureKey of [
    'configuration.card_product',
    'configuration.currency_display',
    'configuration.app_composition',
    'app.rewards',
    'app.wallet',
  ]) {
    await issueEntitlementGrant(database, {
      userId: id.partnerOwner,
      subjectOrganizationId: id.distributor,
      featureKey,
      effect: 'allow',
      priority: 50,
      transferBehavior: 'retain',
      sourceReference: `styling-test:${featureKey}`,
      requestId: `mensa-styling-entitlement:${featureKey}`,
    });
  }
  await publishConfiguration('card_product', {
    name: 'Mensa Card',
    description: 'Provider-managed loyalty card',
    providerStyling: {
      gradientStart: '#112233',
      gradientMiddle: '#445566',
      gradientEnd: '#778899',
    },
  });
  await publishConfiguration('currency_display', {
    code: 'MENSA',
    singularName: 'Mensa point',
    pluralName: 'Mensa points',
    symbol: 'MP',
    precision: 0,
    symbolPosition: 'suffix',
  });
  await publishConfiguration('app_composition', {
    homeTitle: 'Mensa member app',
    modules: [
      { key: 'app.wallet', label: 'Wallet', enabled: true, order: 0 },
      { key: 'app.rewards', label: 'Rewards', enabled: true, order: 1 },
    ],
  });
}, 30_000);

afterAll(async () => {
  await client.close();
});

describe('M02 Distributor styling commands', () => {
  it('dispatches once, verifies authoritative readback, and safely replays', async () => {
    const provider = fakeStylingProvider();
    const input = {
      userId: id.owner,
      distributorOrganizationId: id.distributor,
      idempotencyKey: '98200000-0000-4000-8000-000000000001',
      requestId: 'mensa-styling-publish',
    };
    const first = await publishDistributorStyling(database, input, {
      ports: provider.ports,
      flagEnabled: () => true,
    });
    expect(first).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'matched',
      operationKey: mensaDistributorOperations.patchStyling.key,
      providerRequestId: 'provider-write-1',
    });
    expect(provider.writes).toEqual([
      {
        pathParameters: { distributor_card_uuid: id.cardExternal },
        request: {
          mcash_title: 'Mensa point',
          gradient_start: '#112233',
          gradient_middle: '#445566',
          gradient_end: '#778899',
        },
      },
    ]);
    expect(provider.readCount()).toBe(2);

    const replay = await publishDistributorStyling(
      database,
      { ...input, requestId: 'mensa-styling-replay' },
      {
        ports: provider.ports,
        flagEnabled: () => true,
      }
    );
    expect(replay).toEqual(first);
    expect(provider.writes).toHaveLength(1);
    expect(provider.readCount()).toBe(2);

    const commands = await client.query<{
      status: string;
      reconciliation_status: string;
      dispatch_count: number;
      safe_input: Record<string, unknown>;
      safe_readback: Record<string, unknown>;
    }>(`
      select status, reconciliation_status, dispatch_count, safe_input, safe_readback
        from internal.provider_command_intents
       where id = '${first.commandId}'
    `);
    expect(commands.rows[0]).toMatchObject({
      status: 'succeeded',
      reconciliation_status: 'matched',
      dispatch_count: 1,
    });
    expect(JSON.stringify(commands.rows[0])).not.toContain(
      'MCARDS_MENSA_STYLING_TOKEN'
    );
  });

  it('fails closed before provider IO when disabled or unentitled', async () => {
    const provider = fakeStylingProvider();
    await expect(
      publishDistributorStyling(
        database,
        {
          userId: id.owner,
          distributorOrganizationId: id.distributor,
          idempotencyKey: '98200000-0000-4000-8000-000000000002',
          requestId: 'mensa-styling-disabled',
        },
        { ports: provider.ports, flagEnabled: () => false }
      )
    ).rejects.toMatchObject({ code: 'provider_command_disabled' });
    await expect(
      publishDistributorStyling(
        database,
        {
          userId: id.owner,
          distributorOrganizationId: id.unentitledDistributor,
          idempotencyKey: '98200000-0000-4000-8000-000000000003',
          requestId: 'mensa-styling-unentitled',
        },
        { ports: provider.ports, flagEnabled: () => true }
      )
    ).rejects.toMatchObject({ code: 'provider_command_not_entitled' });
    expect(provider.writes).toHaveLength(0);
    expect(provider.readCount()).toBe(0);
  });

  it('records a successful write with divergent readback for reconciliation', async () => {
    const provider = fakeStylingProvider({ divergentReadback: true });
    const result = await publishDistributorStyling(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        idempotencyKey: '98200000-0000-4000-8000-000000000004',
        requestId: 'mensa-styling-divergent',
      },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(result).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'divergent',
    });
    expect(provider.writes).toHaveLength(1);
  });
});

describe('M02 Distributor feature-bundle commands', () => {
  it('uses approved local keys for add, no-op replay, and atomic ordering', async () => {
    const provider = fakeFeatureProvider();
    await expect(
      mapProviderFeatureCatalogLink(
        database,
        {
          userId: id.platformAdmin,
          connectionId: id.connection,
          featureKey: 'app.rewards',
          providerFeatureId: id.rewardsFeature,
          requestId: 'mensa-feature-link-refresh',
        },
        { ports: provider.ports }
      )
    ).resolves.toMatchObject({
      featureKey: 'app.rewards',
      providerFeatureId: id.rewardsFeature,
      status: 'active',
    });
    await expect(
      executeDistributorFeatureCommand(
        database,
        {
          userId: id.owner,
          distributorOrganizationId: id.distributor,
          idempotencyKey: '98200000-0000-4000-8000-000000000011',
          requestId: 'mensa-feature-unentitled',
          command: { action: 'add', featureKey: 'app.unentitled' },
        },
        { ports: provider.ports, flagEnabled: () => true }
      )
    ).rejects.toMatchObject({ code: 'provider_command_not_entitled' });
    expect(provider.writes).toHaveLength(0);

    const rewards = await executeDistributorFeatureCommand(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        idempotencyKey: '98200000-0000-4000-8000-000000000012',
        requestId: 'mensa-feature-add-rewards',
        command: { action: 'add', featureKey: 'app.rewards' },
      },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(rewards).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'matched',
      operationKey: mensaDistributorOperations.addFeatures.key,
    });
    const wallet = await executeDistributorFeatureCommand(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        idempotencyKey: '98200000-0000-4000-8000-000000000013',
        requestId: 'mensa-feature-add-wallet',
        command: { action: 'add', featureKey: 'app.wallet' },
      },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(wallet.reconciliationStatus).toBe('matched');

    const duplicate = await executeDistributorFeatureCommand(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        idempotencyKey: '98200000-0000-4000-8000-000000000014',
        requestId: 'mensa-feature-add-rewards-noop',
        command: { action: 'add', featureKey: 'app.rewards' },
      },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(duplicate).toMatchObject({
      status: 'reconciled',
      reconciliationStatus: 'matched',
    });
    expect(provider.writes).toHaveLength(2);

    const reordered = await executeDistributorFeatureCommand(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        idempotencyKey: '98200000-0000-4000-8000-000000000015',
        requestId: 'mensa-feature-order',
        command: {
          action: 'reorder',
          featureKeys: ['app.wallet', 'app.rewards'],
        },
      },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(reordered).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'matched',
      operationKey: mensaDistributorOperations.reorderFeatures.key,
    });

    const workspace = await loadDistributorFeatureBundle(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        requestId: 'mensa-feature-workspace',
      },
      { ports: provider.ports }
    );
    expect(
      workspace.catalog
        .filter(({ bundled }) => bundled)
        .sort((left, right) => (left.sortOrder ?? 0) - (right.sortOrder ?? 0))
        .map(({ featureKey }) => featureKey)
    ).toEqual(['app.wallet', 'app.rewards']);
    await publishConfiguration(
      'app_composition',
      {
        homeTitle: 'Mensa member app',
        modules: [
          { key: 'app.wallet', label: 'Wallet', enabled: false, order: 0 },
          { key: 'app.rewards', label: 'Rewards', enabled: true, order: 1 },
        ],
      },
      1
    );
    const disabled = await executeDistributorFeatureCommand(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        idempotencyKey: '98200000-0000-4000-8000-000000000016',
        requestId: 'mensa-feature-disable-wallet',
        command: {
          action: 'set_bundle',
          featureKey: 'app.wallet',
          bundled: false,
        },
      },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(disabled).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'matched',
      operationKey: mensaDistributorOperations.updateFeature.key,
    });

    await publishConfiguration(
      'app_composition',
      {
        homeTitle: 'Mensa member app',
        modules: [
          { key: 'app.rewards', label: 'Rewards', enabled: true, order: 0 },
        ],
      },
      2
    );
    const removed = await executeDistributorFeatureCommand(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        idempotencyKey: '98200000-0000-4000-8000-000000000017',
        requestId: 'mensa-feature-remove-wallet',
        command: { action: 'remove', featureKey: 'app.wallet' },
      },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(removed).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'matched',
      operationKey: mensaDistributorOperations.removeFeature.key,
    });
    expect(provider.writes.map(({ operationKey }) => operationKey)).toEqual([
      mensaDistributorOperations.addFeatures.key,
      mensaDistributorOperations.addFeatures.key,
      mensaDistributorOperations.reorderFeatures.key,
      mensaDistributorOperations.updateFeature.key,
      mensaDistributorOperations.removeFeature.key,
    ]);
  }, 30_000);

  it('durably reconciles every mapped card and replays the parent safely', async () => {
    await client.exec(`
      insert into internal.mcards_mapping_sets (
        id, distributor_organization_id, connection_id, version, status,
        association_confirmed, confirmed_by_user_id, confirmed_at,
        last_validated_at, last_validation_attempt_at, last_validation_success_at,
        created_by_user_id, updated_by_user_id
      ) values (
        '${id.mappingSetTwo}', '${id.distributor}', '${id.connection}', 2, 'draft',
        true, '${id.owner}', now(), now(), now(), now(),
        '${id.owner}', '${id.owner}'
      );
      insert into internal.external_mappings (
        id, mapping_set_id, resource_type, external_id, is_primary,
        created_by_user_id, updated_by_user_id
      ) values
        (
          '68200000-0000-4000-8000-000000000040',
          '${id.mappingSetTwo}', 'distributor', '${id.distributorExternal}', false,
          '${id.owner}', '${id.owner}'
        ),
        (
          '68200000-0000-4000-8000-000000000041',
          '${id.mappingSetTwo}', 'distributor_card', '${id.cardExternal}', true,
          '${id.owner}', '${id.owner}'
        ),
        (
          '68200000-0000-4000-8000-000000000042',
          '${id.mappingSetTwo}', 'distributor_card', '${id.cardExternalTwo}', false,
          '${id.owner}', '${id.owner}'
        );
      update internal.mcards_mapping_sets
         set status = 'retired', retired_by_user_id = '${id.owner}',
             retired_at = now(), updated_at = now(),
             updated_by_user_id = '${id.owner}'
       where id = '${id.mappingSet}';
      update internal.mcards_mapping_sets
         set status = 'active', activated_by_user_id = '${id.owner}',
             activated_at = now(), updated_at = now(),
             updated_by_user_id = '${id.owner}'
       where id = '${id.mappingSetTwo}'
    `);
    const provider = fakeFeatureProvider({ cardScoped: true });
    const input = {
      userId: id.owner,
      distributorOrganizationId: id.distributor,
      idempotencyKey: '98200000-0000-4000-8000-000000000018',
      requestId: 'mensa-feature-reconcile-two-cards',
    };
    const result = await reconcileDistributorFeatureBundle(
      database,
      input,
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(result).toMatchObject({
      mappedCardCount: 2,
      status: 'reconciled',
      cards: [
        { status: 'reconciled' },
        { status: 'reconciled' },
      ],
    });
    expect(
      provider.writes.filter(
        ({ operationKey }) =>
          operationKey === mensaDistributorOperations.addFeatures.key
      )
    ).toHaveLength(2);
    expect(new Set(provider.writes.map(({ cardId }) => cardId))).toEqual(
      new Set([id.cardExternal, id.cardExternalTwo])
    );
    const writeCount = provider.writes.length;
    const replay = await reconcileDistributorFeatureBundle(
      database,
      { ...input, requestId: 'mensa-feature-reconcile-two-cards-replay' },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(replay).toMatchObject({
      reconciliationId: result.reconciliationId,
      status: 'reconciled',
    });
    expect(provider.writes).toHaveLength(writeCount);
    const persisted = await client.query<{
      status: string;
      completed_cards: number;
      child_count: number;
    }>(`
      select parent.status, parent.completed_cards,
             count(child.distributor_card_external_id)::int as child_count
      from internal.provider_feature_reconciliations parent
      inner join internal.provider_feature_reconciliation_cards child
        on child.reconciliation_id = parent.id
      where parent.id = '${result.reconciliationId}'
      group by parent.id
    `);
    expect(persisted.rows[0]).toEqual({
      status: 'reconciled',
      completed_cards: 2,
      child_count: 2,
    });
  }, 30_000);

  it('retains partial and ambiguous child evidence without retrying a mutation', async () => {
    const divergentProvider = fakeFeatureProvider({
      cardScoped: true,
      divergentCardId: id.cardExternalTwo,
    });
    const partial = await reconcileDistributorFeatureBundle(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        idempotencyKey: '98200000-0000-4000-8000-000000000019',
        requestId: 'mensa-feature-reconcile-partial',
      },
      { ports: divergentProvider.ports, flagEnabled: () => true }
    );
    expect(partial).toMatchObject({
      status: 'action_required',
      cards: [
        { cardId: id.cardExternal, status: 'reconciled' },
        { cardId: id.cardExternalTwo, status: 'action_required' },
      ],
    });
    const partialParent = await client.query<{
      status: string;
      completed_cards: number;
      total_cards: number;
    }>(`
      select status, completed_cards, total_cards
      from internal.provider_feature_reconciliations
      where id = '${partial.reconciliationId}'
    `);
    expect(partialParent.rows[0]).toEqual({
      status: 'partial',
      completed_cards: 1,
      total_cards: 2,
    });

    const ambiguousProvider = fakeFeatureProvider({
      cardScoped: true,
      ambiguousCardId: id.cardExternalTwo,
    });
    const ambiguous = await reconcileDistributorFeatureBundle(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        idempotencyKey: '98200000-0000-4000-8000-000000000020',
        requestId: 'mensa-feature-reconcile-ambiguous',
      },
      { ports: ambiguousProvider.ports, flagEnabled: () => true }
    );
    expect(ambiguous).toMatchObject({
      status: 'action_required',
      cards: [
        { status: 'reconciled' },
        { status: 'action_required' },
      ],
    });
    const ambiguousWrites = ambiguousProvider.writes.filter(
      ({ cardId }) => cardId === id.cardExternalTwo
    );
    expect(ambiguousWrites).toHaveLength(1);
    const ambiguousCommands = await client.query<{ status: string }>(`
      select status from internal.provider_command_intents
      where distributor_organization_id = '${id.distributor}'
        and id = any(
          select jsonb_array_elements_text(command_ids)::uuid
          from internal.provider_feature_reconciliation_cards
          where reconciliation_id = '${ambiguous.reconciliationId}'
            and distributor_card_external_id = '${id.cardExternalTwo}'
        )
    `);
    expect(ambiguousCommands.rows).toEqual([{ status: 'ambiguous' }]);
  }, 30_000);

  it('automatically removes revoked features from every card and blocks safely before an unmapped assignment cleanup', async () => {
    await client.exec(`
      insert into app.entitlement_grants (
        id, subject_organization_id, feature_key, source_kind,
        source_organization_id, source_reference, effect, priority, status,
        transfer_behavior, valid_from, constraint_schema_version,
        constraint_hash, constraints, created_by_user_id, updated_by_user_id
      ) values (
        '68200000-0000-4000-8000-000000000060', '${id.distributor}',
        'app.rewards', 'partner', '${id.partner}', 'revocation-test:r1',
        'deny', 1000, 'active', 'revoke', now(), 1,
        '${'a'.repeat(64)}', '{}', '${id.partnerOwner}', '${id.partnerOwner}'
      );
      insert into app.agency_feature_provider_projections (
        partner_organization_id, distributor_organization_id, feature_key,
        desired_allowed, desired_revision, desired_content_hash, source,
        effective_grant_ids, transfer_behavior, expected_operation,
        reconciliation_status, updated_by_user_id
      ) values (
        '${id.partner}', '${id.distributor}', 'app.rewards', false, 1,
        '${'b'.repeat(64)}', 'agency_management',
        '["68200000-0000-4000-8000-000000000060"]', 'revoke',
        'distributor_card_cleanup', 'cleanup_pending', '${id.partnerOwner}'
      )
      on conflict (partner_organization_id, distributor_organization_id, feature_key)
      do update set desired_allowed = false, desired_revision = 1,
        desired_content_hash = '${'b'.repeat(64)}',
        expected_operation = 'distributor_card_cleanup',
        reconciliation_status = 'cleanup_pending',
        updated_by_user_id = '${id.partnerOwner}'
    `);
    const provider = fakeFeatureProvider({
      cardScoped: true,
      initialFeatureIds: [id.rewardsFeature],
    });
    const handler = createAgencyFeaturePolicyChangedHandler(database, {
      ports: provider.ports,
      flagEnabled: () => true,
    });
    const result = await handler({
      id: '68200000-0000-4000-8000-000000000061',
      type: 'agency.feature_policy.changed',
      schemaVersion: 1,
      aggregateType: 'organization',
      aggregateId: id.distributor,
      organizationId: id.partner,
      payload: {
        actorUserId: id.partnerOwner,
        partnerOrganizationId: id.partner,
        distributorOrganizationId: id.distributor,
        changedFeatureKeys: ['app.rewards'],
        revisions: { 'app.rewards': 1 },
      },
      idempotencyKey: 'revocation-test:r1',
      attemptCount: 1,
      maxAttempts: 8,
      workerId: 'test-worker',
    });
    expect(result).toMatchObject({
      outcome: 'failed',
      errorCode: 'agency_feature_revocation_blocked',
      retryable: false,
    });
    expect(
      provider.writes.filter(
        ({ operationKey }) =>
          operationKey === mensaDistributorOperations.removeFeature.key
      )
    ).toHaveLength(2);
    const projection = await client.query<{
      reconciliation_status: string;
      expected_operation: string;
      safe_error_code: string;
    }>(`
      select reconciliation_status, expected_operation, safe_error_code
      from app.agency_feature_provider_projections
      where partner_organization_id = '${id.partner}'
        and distributor_organization_id = '${id.distributor}'
        and feature_key = 'app.rewards'
    `);
    expect(projection.rows[0]).toEqual({
      reconciliation_status: 'blocked',
      expected_operation: 'marketer_assignment_reconcile',
      safe_error_code: 'provider_assignment_mapping_required',
    });
  }, 30_000);
});

describe('M02 private configuration assets', () => {
  it('validates, privately stages, scans, and fails closed before publication', async () => {
    const storage = memoryAssetStorage();
    const cleanScanner: ConfigurationAssetScannerPort = {
      async scan() {
        return {
          clean: true,
          evidenceReference: 'scanner:test:clean',
        };
      },
    };
    const bytes = Uint8Array.from(
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64'
      )
    );
    const ready = await stageConfigurationAsset(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        purpose: 'mcash_icon',
        fileName: 'mensa-icon.png',
        contentType: 'image/png',
        bytes,
        requestId: 'mensa-asset-clean',
      },
      {
        storage,
        scanner: cleanScanner,
        flagEnabled: () => true,
      }
    );
    expect(ready).toMatchObject({
      purpose: 'mcash_icon',
      scanStatus: 'clean',
      status: 'ready',
      providerUrl: null,
      width: 1,
      height: 1,
    });
    expect(storage.objects.size).toBe(1);
    await publishConfiguration(
      'currency_display',
      {
        code: 'MENSA',
        singularName: 'Mensa point',
        pluralName: 'Mensa points',
        symbol: 'MP',
        precision: 0,
        symbolPosition: 'suffix',
        iconAssetId: ready.assetId,
      },
      1
    );
    const provider = fakeStylingProvider();
    const publication = await publishConfigurationAsset(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        assetId: ready.assetId,
        idempotencyKey: '98200000-0000-4000-8000-000000000021',
        requestId: 'mensa-asset-publish',
      },
      {
        storage,
        ports: provider.ports,
        flagEnabled: () => true,
      }
    );
    expect(publication).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'matched',
      assetStatus: 'published',
      providerUrl: 'https://assets.mcards.test/mcash-icon.png',
      operationKey: mensaDistributorOperations.uploadMCashIcon.key,
    });

    const rejected = await stageConfigurationAsset(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        purpose: 'mcash_icon',
        fileName: 'rejected.png',
        contentType: 'image/png',
        bytes,
        requestId: 'mensa-asset-rejected',
      },
      {
        storage,
        scanner: {
          async scan() {
            return {
              clean: false,
              evidenceReference: 'scanner:test:signature',
            };
          },
        },
        flagEnabled: () => true,
      }
    );
    expect(rejected).toMatchObject({
      scanStatus: 'rejected',
      status: 'failed',
      providerUrl: null,
    });
    const divergentAsset = await stageConfigurationAsset(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        purpose: 'mcash_icon',
        fileName: 'divergent.png',
        contentType: 'image/png',
        bytes,
        requestId: 'mensa-asset-divergent-stage',
      },
      {
        storage,
        scanner: cleanScanner,
        flagEnabled: () => true,
      }
    );
    await publishConfiguration(
      'currency_display',
      {
        code: 'MENSA',
        singularName: 'Mensa point',
        pluralName: 'Mensa points',
        symbol: 'MP',
        precision: 0,
        symbolPosition: 'suffix',
        iconAssetId: divergentAsset.assetId,
      },
      2
    );
    const divergent = await publishConfigurationAsset(
      database,
      {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        assetId: divergentAsset.assetId,
        idempotencyKey: '98200000-0000-4000-8000-000000000022',
        requestId: 'mensa-asset-divergent-publish',
      },
      {
        storage,
        ports: fakeStylingProvider({
          divergentAssetReadback: true,
        }).ports,
        flagEnabled: () => true,
      }
    );
    expect(divergent).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'divergent',
      assetStatus: 'failed',
      providerUrl: null,
    });
    const beforeRecovery = await loadConfigurationAssets(database, {
      userId: id.owner,
      distributorOrganizationId: id.distributor,
      requestId: 'mensa-assets-before-recovery',
    });
    expect(
      beforeRecovery.assets.find(
        ({ assetId }) => assetId === divergentAsset.assetId
      )
    ).toMatchObject({ status: 'failed', providerUrl: null });
    await recordProviderCommandManualReconciliation(database, {
      userId: id.platformAdmin,
      commandId: divergent.commandId,
      outcome: 'matched',
      evidenceReference: 'provider-console:asset-verified',
      reason: 'Operator verified the content and current provider URL.',
      providerUrl: 'https://assets.mcards.test/operator-verified.png',
      requestId: 'mensa-asset-manual-reconciliation',
    });

    await expect(
      stageConfigurationAsset(
        database,
        {
          userId: id.owner,
          distributorOrganizationId: id.distributor,
          purpose: 'splash_screen',
          fileName: 'wrong-size.png',
          contentType: 'image/png',
          bytes,
          requestId: 'mensa-asset-wrong-size',
        },
        {
          storage,
          scanner: cleanScanner,
          flagEnabled: () => true,
        }
      )
    ).rejects.toMatchObject({ code: 'configuration_asset_invalid' });
    expect(storage.objects.size).toBe(3);

    const assets = await loadConfigurationAssets(database, {
      userId: id.owner,
      distributorOrganizationId: id.distributor,
      requestId: 'mensa-assets-list',
    });
    expect(assets.assets).toHaveLength(3);
    expect(
      assets.assets.find(({ assetId }) => assetId === ready.assetId)
    ).toMatchObject({
      status: 'published',
      providerUrl: 'https://assets.mcards.test/mcash-icon.png',
    });
    expect(
      assets.assets.find(({ assetId }) => assetId === rejected.assetId)
    ).toMatchObject({ status: 'failed', providerUrl: null });
    expect(
      assets.assets.find(({ assetId }) => assetId === divergentAsset.assetId)
    ).toMatchObject({
      status: 'published',
      providerUrl: 'https://assets.mcards.test/operator-verified.png',
    });
  });
});

async function publishConfiguration(
  kind: 'card_product' | 'currency_display' | 'app_composition',
  document: Record<string, unknown>,
  expectedRevision = 0
) {
  const draft = await saveConfigurationDraft(database, {
    userId: id.owner,
    distributorOrganizationId: id.distributor,
    kind,
    schemaVersion: 1,
    expectedRevision,
    document,
    requestId: `mensa-styling-draft:${kind}`,
  });
  const submission = await submitConfigurationForModeration(database, {
    userId: id.owner,
    distributorOrganizationId: id.distributor,
    kind,
    expectedRevision: draft.revision,
    requestId: `mensa-styling-submit:${kind}`,
  });
  expect(submission.moderationStatus).toBe('approved');
  await publishConfigurationVersion(database, {
    userId: id.owner,
    distributorOrganizationId: id.distributor,
    kind,
    versionId: submission.versionId,
    requestId: `mensa-styling-publish:${kind}`,
  });
}

function fakeFeatureProvider(options: {
  cardScoped?: boolean;
  divergentCardId?: string;
  ambiguousCardId?: string;
  initialFeatureIds?: string[];
} = {}): {
  ports: MCardsProviderPorts;
  writes: Array<{ operationKey: string; request: unknown; cardId: string | undefined }>;
} {
  const catalog = [
    {
      feature_uuid: id.rewardsFeature,
      display_title: 'Rewards',
      unrestricted: false,
    },
    {
      feature_uuid: id.walletFeature,
      display_title: 'Wallet',
      unrestricted: false,
    },
    {
      feature_uuid: id.unentitledFeature,
      display_title: 'Unavailable',
      unrestricted: false,
    },
  ];
  const assignments = new Map<string, {
    bundledFeatureId: string;
    bundled: boolean;
    sortOrder: number;
  }>();
  const bundleId = (cardId: string | undefined, featureId: string) => {
    const suffix = featureId === id.rewardsFeature ? '1' : featureId === id.walletFeature ? '2' : '3';
    const cardSuffix = options.cardScoped
      ? cardId === id.cardExternalTwo ? '5' : '4'
      : '2';
    return `68200000-0000-4000-8000-0000000000${cardSuffix}${suffix}`;
  };
  const assignmentKey = (cardId: string | undefined, featureId: string) =>
    options.cardScoped ? `${cardId}:${featureId}` : featureId;
  for (const cardId of options.cardScoped
    ? [id.cardExternal, id.cardExternalTwo]
    : [undefined]) {
    for (const [index, featureId] of (options.initialFeatureIds ?? []).entries()) {
      assignments.set(assignmentKey(cardId, featureId), {
        bundledFeatureId: bundleId(cardId, featureId),
        bundled: true,
        sortOrder: index,
      });
    }
  }
  const writes: Array<{ operationKey: string; request: unknown; cardId: string | undefined }> = [];
  const cardFeatures = (cardId: string | undefined) =>
    catalog.map((feature) => {
      const assignment = assignments.get(assignmentKey(cardId, feature.feature_uuid));
      return {
        feature,
        bundled_feature: assignment
          ? {
              bundled_feature_uuid: assignment.bundledFeatureId,
              bundled: assignment.bundled,
              sort_order: assignment.sortOrder,
            }
          : null,
      };
    });
  const distributors: DistributorsV1Port = {
    family: 'distributors',
    async read<T>(
      operation: ProviderOperation<T>,
      input: ProviderReadInput
    ): Promise<ProviderResponse<T>> {
      let data: unknown;
      if (operation.key === lyraFeatureOperationKey('catalog')) {
        data = {
          features: catalog,
          pagination: {
            page: 1,
            per_page: 100,
            count: catalog.length,
            total_count: catalog.length,
          },
        };
      } else if (operation.key === lyraFeatureOperationKey('detail')) {
        const providerFeatureId = input.pathParameters?.feature_uuid;
        data = {
          feature: catalog.find(
            ({ feature_uuid }) => feature_uuid === providerFeatureId
          ),
        };
      } else if (operation.key === lyraFeatureOperationKey('bundle')) {
        data = {
          card_features: cardFeatures(input.pathParameters?.distributor_card_uuid),
          pagination: {
            page: 1,
            per_page: 100,
            count: catalog.length,
            total_count: catalog.length,
          },
        };
      } else {
        throw new Error(`Unexpected feature read ${operation.key}`);
      }
      return {
        data: operation.responseSchema.parse(data),
        evidence: evidence(operation.key, input, `feature-read-${writes.length}`),
      };
    },
    async write<TRequest, TResponse>(
      operation: ProviderWriteOperation<TRequest, TResponse>,
      input: ProviderWriteInput<TRequest>
    ): Promise<ProviderResponse<TResponse>> {
      const cardId = input.pathParameters?.distributor_card_uuid;
      writes.push({ operationKey: operation.key, request: input.request, cardId });
      if (
        cardId === options.ambiguousCardId
        && operation.key === mensaDistributorOperations.addFeatures.key
      ) {
        throw new MCardsProviderError({
          code: 'request_timeout',
          message: 'The provider outcome is unknown',
          retryable: false,
          evidence: evidence(operation.key, input, `feature-write-${writes.length}`),
        });
      }
      let data: unknown;
      if (operation.key === mensaDistributorOperations.addFeatures.key) {
        const request = input.request as {
          feature_uuids: string[];
          bundled: boolean;
        };
        const results = request.feature_uuids.map((providerFeatureId) => {
          const assignment = {
            bundledFeatureId: bundleId(cardId, providerFeatureId),
            bundled: request.bundled,
            sortOrder: [...assignments.keys()].filter((key) =>
              !options.cardScoped || key.startsWith(`${cardId}:`)
            ).length,
          };
          if (cardId !== options.divergentCardId) {
            assignments.set(assignmentKey(cardId, providerFeatureId), assignment);
          }
          return {
            feature: { feature_uuid: providerFeatureId },
            bundled_feature: {
              bundled_feature_uuid: assignment.bundledFeatureId,
              bundled: assignment.bundled,
              sort_order: assignment.sortOrder,
            },
          };
        });
        data = { results };
      } else if (
        operation.key === mensaDistributorOperations.updateFeature.key
      ) {
        const bundleId = input.pathParameters?.bundled_feature_uuid;
        const entry = [...assignments.entries()].find(
          ([, assignment]) => assignment.bundledFeatureId === bundleId
        );
        if (!entry) throw new Error('Unknown fake bundle');
        entry[1].bundled = (input.request as { bundled: boolean }).bundled;
        data = {
          bundled_feature_uuid: entry[1].bundledFeatureId,
          bundled: entry[1].bundled,
          sort_order: entry[1].sortOrder,
        };
      } else if (
        operation.key === mensaDistributorOperations.removeFeature.key
      ) {
        const bundleId = input.pathParameters?.bundled_feature_uuid;
        const entry = [...assignments.entries()].find(
          ([, assignment]) => assignment.bundledFeatureId === bundleId
        );
        if (entry) assignments.delete(entry[0]);
        data = null;
      } else if (
        operation.key === mensaDistributorOperations.reorderFeatures.key
      ) {
        const order = (
          input.request as { bundled_feature_uuids: string[] }
        ).bundled_feature_uuids;
        order.forEach((bundleId, index) => {
          const entry = [...assignments.values()].find(
            (assignment) => assignment.bundledFeatureId === bundleId
          );
          if (entry) entry.sortOrder = index;
        });
        data = {};
      } else {
        throw new Error(`Unexpected feature write ${operation.key}`);
      }
      return {
        data: operation.responseSchema.parse(data),
        evidence: evidence(
          operation.key,
          input,
          `feature-write-${writes.length}`
        ),
      };
    },
  };
  return {
    ports: { ...createMCardsProviderPorts(), distributors },
    writes,
  };
}

function memoryAssetStorage(): ConfigurationAssetStoragePort & {
  objects: Map<string, Uint8Array>;
} {
  const objects = new Map<string, Uint8Array>();
  return {
    objects,
    async putPrivate(input) {
      if (objects.has(input.objectKey)) throw new Error('duplicate object');
      objects.set(input.objectKey, Uint8Array.from(input.bytes));
    },
    async getPrivate(objectKey) {
      const value = objects.get(objectKey);
      if (!value) throw new Error('object missing');
      return Uint8Array.from(value);
    },
    async removePrivate(objectKey) {
      objects.delete(objectKey);
    },
  };
}

function lyraFeatureOperationKey(
  kind: 'catalog' | 'detail' | 'bundle'
) {
  return {
    catalog: 'distributors.get.api.distributors.v1.features',
    detail: 'distributors.get.api.distributors.v1.features.feature.uuid',
    bundle:
      'distributors.get.api.distributors.v1.distributor.cards.distributor.card.uuid.features',
  }[kind];
}

function fakeStylingProvider(
  options: {
    divergentReadback?: boolean;
    divergentAssetReadback?: boolean;
  } = {}
): {
  ports: MCardsProviderPorts;
  writes: Array<{
    pathParameters: Readonly<Record<string, string>> | undefined;
    request: unknown;
  }>;
  readCount: () => number;
} {
  let styling: Record<string, unknown> = { mcash_title: 'Previous title' };
  let reads = 0;
  const writes: Array<{
    pathParameters: Readonly<Record<string, string>> | undefined;
    request: unknown;
  }> = [];
  const distributors: DistributorsV1Port = {
    family: 'distributors',
    async read<T>(
      operation: ProviderOperation<T>,
      input: ProviderReadInput
    ): Promise<ProviderResponse<T>> {
      reads += 1;
      const observed =
        options.divergentReadback && reads > 1
          ? { ...styling, gradient_end: '#000000' }
          : options.divergentAssetReadback && reads > 1
            ? { ...styling, mcash_icon_url: 'https://assets.mcards.test/other.png' }
          : styling;
      return {
        data: operation.responseSchema.parse({ styling: observed }),
        evidence: evidence(operation.key, input, `provider-read-${reads}`),
      };
    },
    async write<TRequest, TResponse>(
      operation: ProviderWriteOperation<TRequest, TResponse>,
      input: ProviderWriteInput<TRequest>
    ): Promise<ProviderResponse<TResponse>> {
      writes.push({
        pathParameters: input.pathParameters,
        request: input.request,
      });
      if (operation.key === mensaDistributorOperations.uploadMCashIcon.key) {
        styling = {
          ...styling,
          mcash_icon_url: 'https://assets.mcards.test/mcash-icon.png',
        };
        return {
          data: operation.responseSchema.parse({
            mcash_icon_url: styling.mcash_icon_url,
          }),
          evidence: evidence(
            operation.key,
            input,
            `provider-write-${writes.length}`
          ),
        };
      }
      if (
        operation.key === mensaDistributorOperations.uploadSplashScreen.key
      ) {
        styling = {
          ...styling,
          splash_screen_image_url:
            'https://assets.mcards.test/splash-screen.png',
        };
        return {
          data: operation.responseSchema.parse({
            splash_screen_image_url: styling.splash_screen_image_url,
          }),
          evidence: evidence(
            operation.key,
            input,
            `provider-write-${writes.length}`
          ),
        };
      }
      styling = { ...(input.request as Record<string, unknown>) };
      return {
        data: operation.responseSchema.parse({ styling }),
        evidence: evidence(operation.key, input, `provider-write-${writes.length}`),
      };
    },
  };
  return {
    ports: { ...createMCardsProviderPorts(), distributors },
    writes,
    readCount: () => reads,
  };
}

function evidence(
  operationKey: string,
  input: ProviderReadInput | ProviderWriteInput<unknown>,
  providerRequestId: string
): ProviderRequestEvidence {
  const now = new Date().toISOString();
  return {
    operationKey,
    connectionId: input.connection.id,
    environment: input.connection.environment,
    correlationId: input.correlationId,
    providerRequestId,
    attemptedAt: now,
    succeededAt: now,
    attempts: 1,
    rateLimit: {
      limit: null,
      remaining: null,
      resetAt: null,
      retryAfterSeconds: null,
    },
  };
}
