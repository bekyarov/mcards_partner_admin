import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  approvePlatformAdminFeatureDraft,
  createPlatformProviderFeature,
  createMCardsProviderPorts,
  distributionOperations,
  executePlatformAdminSyndicationCommand,
  MCardsProviderError,
  mensaAdminOperations,
  publishPlatformAdminFeatureAsset,
  publishPlatformAdminFeaturePatch,
  recordProviderCommandManualReconciliation,
  removePlatformAdminFeatureBanner,
  savePlatformAdminFeatureDraft,
  stagePlatformAdminFeatureAsset,
  syncPlatformProviderFeatureCatalog,
  loadPlatformProviderFeatureCatalog,
  type AdminV1Port,
  type ConfigurationAssetScannerPort,
  type ConfigurationAssetStoragePort,
  type MCardsProviderPorts,
  type MarketerV1Port,
  type ProviderOperation,
  type ProviderRequestEvidence,
  type ProviderResponse,
  type ProviderWriteOperation,
} from '../../modules/integrations-mcards';
import type {
  ProviderReadInput,
  ProviderWriteInput,
} from '../../modules/integrations-mcards/application/ports/provider-read-port';
import { RequestAccessDeniedError } from '../../modules/identity-access/domain/authorization';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  admin: 'c8300000-0000-4000-8000-000000000001',
  outsider: 'c8300000-0000-4000-8000-000000000002',
  connection: '68300000-0000-4000-8000-000000000001',
  feature: '68300000-0000-4000-8000-000000000002',
  marketer: '68300000-0000-4000-8000-000000000003',
  syndication: '68300000-0000-4000-8000-000000000004',
  assignment: '68300000-0000-4000-8000-000000000005',
  distributor: '68300000-0000-4000-8000-000000000006',
  card: '68300000-0000-4000-8000-000000000007',
  banner: '68300000-0000-4000-8000-000000000008',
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
      ('${id.admin}', 'mensa-admin-feature@example.test', 'active'),
      ('${id.outsider}', 'mensa-admin-outsider@example.test', 'active');
    insert into app.platform_memberships (id, user_id, status, valid_from)
    values (
      'f8300000-0000-4000-8000-000000000001',
      '${id.admin}', 'active', '2026-01-01'
    );
    insert into app.platform_membership_roles (
      platform_membership_id, role_template_id
    ) values (
      'f8300000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001'
    );
    insert into app.feature_catalog (key, name, category)
    values ('app.provider_rewards', 'Provider rewards', 'app_feature');
    insert into internal.external_connections (
      id, environment, name, status, api_base_url, credential_reference,
      capabilities, health_status, created_by_user_id, updated_by_user_id
    ) values (
      '${id.connection}', 'uat', 'Mensa Admin UAT', 'active',
      'https://staging-us.mcards.com', 'env:MCARDS_MENSA_ADMIN_TOKEN',
      '["admin.read","admin.features.write","marketer.read"]',
      'healthy', '${id.admin}', '${id.admin}'
    );
    insert into internal.provider_feature_catalog_links (
      connection_id, feature_key, provider_feature_external_id, status,
      created_by_user_id, updated_by_user_id
    ) values (
      '${id.connection}', 'app.provider_rewards', '${id.feature}', 'active',
      '${id.admin}', '${id.admin}'
    );
  `);
}, 30_000);

afterAll(async () => {
  await client.close();
});

describe('M03 platform Admin feature control', () => {
  it('creates a provider feature once and mirrors authoritative read-back', async () => {
    const provider = fakeAdminProvider();
    const input = {
      userId: id.admin,
      connectionId: id.connection,
      idempotencyKey: '98300000-0000-4000-8000-000000000010',
      requestId: 'mensa-admin-feature-create',
      feature: {
        marketer_uuid: id.marketer,
        type: 'app',
        subtype: 'rewards',
        offer_type: 'standard',
        display_title: 'Created rewards',
        display_subtitle: 'Created in Network Builder',
        display_description: 'A provider-authoritative feature.',
        status: 'active',
        category: 'Rewards',
        unrestricted: false,
      },
    };
    const created = await createPlatformProviderFeature(database, input, {
      ports: provider.ports,
      flagEnabled: () => true,
    });
    expect(created).toMatchObject({
      commandKind: 'admin_feature_create',
      status: 'succeeded',
      reconciliationStatus: 'matched',
      dispatchCount: 1,
      providerFeatureId: id.feature,
      featureKey: 'app.provider_rewards',
    });
    expect(provider.writes).toEqual([
      {
        operationKey: mensaAdminOperations.createFeature.key,
        request: input.feature,
      },
    ]);
    const replay = await createPlatformProviderFeature(
      database,
      { ...input, requestId: 'mensa-admin-feature-create-replay' },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(replay.commandId).toBe(created.commandId);
    expect(provider.writes).toHaveLength(1);
    const mirrored = await loadPlatformProviderFeatureCatalog(database, {
      userId: id.admin,
      connectionId: id.connection,
      requestId: 'mensa-admin-feature-created-catalog',
    });
    expect(mirrored.items).toEqual([
      expect.objectContaining({
        providerFeatureId: id.feature,
        localFeatureKey: 'app.provider_rewards',
        displayTitle: 'Created rewards',
        providerStatus: 'active',
      }),
    ]);
  });

  it('synchronizes the complete Admin feature catalog into the mirror', async () => {
    const provider = fakeAdminProvider();
    const result = await syncPlatformProviderFeatureCatalog(
      database,
      {
        userId: id.admin,
        connectionId: id.connection,
        requestId: 'mensa-admin-feature-catalog-sync',
      },
      { ports: provider.ports }
    );
    expect(result).toMatchObject({
      observedCount: 1,
      pageCount: 1,
    });
    const mirrored = await loadPlatformProviderFeatureCatalog(database, {
      userId: id.admin,
      connectionId: id.connection,
      requestId: 'mensa-admin-feature-catalog-read',
      query: 'Rewards',
    });
    expect(mirrored.pagination.totalCount).toBe(1);
    expect(mirrored.items[0]).toMatchObject({
      providerFeatureId: id.feature,
      localFeatureKey: 'app.provider_rewards',
      displayTitle: 'Rewards',
    });
  });

  it('pins approved intent, dispatches once, reconciles, and replays', async () => {
    const provider = fakeAdminProvider();
    const draft = await savePlatformAdminFeatureDraft(database, {
      userId: id.admin,
      connectionId: id.connection,
      featureKey: 'app.provider_rewards',
      expectedRevision: null,
      document: {
        patch: {
          display_title: 'Approved rewards',
          display_icon_bg_color: '#112233',
        },
        assets: { bannerImageAssetIds: [] },
        distributionIntent: {
          distributionMode: 'provider_value_pending_confirmation',
          marketerAssignmentMode: 'provider_value_pending_confirmation',
        },
        syndicationIntents: [],
      },
      requestId: 'mensa-admin-feature-draft',
    });
    const approved = await approvePlatformAdminFeatureDraft(database, {
      userId: id.admin,
      connectionId: id.connection,
      featureKey: 'app.provider_rewards',
      expectedRevision: draft.revision,
      reason: 'Approved after reviewing the complete downstream impact.',
      confirmed: true,
      requestId: 'mensa-admin-feature-approve',
    });
    const commandInput = {
      userId: id.admin,
      connectionId: id.connection,
      featureKey: 'app.provider_rewards',
      versionId: approved.versionId,
      idempotencyKey: '98300000-0000-4000-8000-000000000001',
      requestId: 'mensa-admin-feature-publish',
    };
    const command = await publishPlatformAdminFeaturePatch(
      database,
      commandInput,
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(command).toMatchObject({
      commandKind: 'admin_feature_update',
      status: 'succeeded',
      reconciliationStatus: 'matched',
      dispatchCount: 1,
    });
    expect(provider.writes).toEqual([
      {
        operationKey: mensaAdminOperations.patchFeature.key,
        request: {
          display_title: 'Approved rewards',
          display_icon_bg_color: '#112233',
        },
      },
    ]);
    const replay = await publishPlatformAdminFeaturePatch(
      database,
      { ...commandInput, requestId: 'mensa-admin-feature-replay' },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(replay.commandId).toBe(command.commandId);
    expect(provider.writes).toHaveLength(1);
    const rows = await client.query<{
      scope_type: string;
      distributor_organization_id: string | null;
      mapping_set_id: string | null;
      provider_feature_version_id: string;
    }>(`
      select scope_type, distributor_organization_id, mapping_set_id,
             provider_feature_version_id
        from internal.provider_command_intents
       where id = '${command.commandId}'
    `);
    expect(rows.rows[0]).toEqual({
      scope_type: 'platform',
      distributor_organization_id: null,
      mapping_set_id: null,
      provider_feature_version_id: approved.versionId,
    });
  });

  it('executes exact approved assignment-mode and status updates behind the operation flag', async () => {
    const provider = fakeAdminProvider();
    const first = await savePlatformAdminFeatureDraft(database, {
      userId: id.admin,
      connectionId: id.connection,
      featureKey: 'app.provider_rewards',
      expectedRevision: 1,
      document: {
        patch: { display_title: 'Approved rewards' },
        assets: { bannerImageAssetIds: [] },
        syndicationIntents: [
          {
            syndicationId: id.syndication,
            action: 'update',
            assignmentMode: 'unconfirmed_mode',
          },
        ],
      },
      requestId: 'mensa-admin-syndication-gated-draft',
    });
    const gatedVersion = await approvePlatformAdminFeatureDraft(database, {
      userId: id.admin,
      connectionId: id.connection,
      featureKey: 'app.provider_rewards',
      expectedRevision: first.revision,
      reason: 'Capture local intent without enabling the unconfirmed mode.',
      confirmed: true,
      requestId: 'mensa-admin-syndication-gated-approve',
    });
    await expect(
      executePlatformAdminSyndicationCommand(
        database,
        {
          userId: id.admin,
          connectionId: id.connection,
          featureKey: 'app.provider_rewards',
          versionId: gatedVersion.versionId,
          syndicationId: id.syndication,
          idempotencyKey: '98300000-0000-4000-8000-000000000002',
          requestId: 'mensa-admin-syndication-gated',
        },
        { ports: provider.ports, flagEnabled: () => true }
      )
    ).resolves.toMatchObject({
      commandKind: 'admin_feature_syndication_update',
      status: 'succeeded',
      reconciliationStatus: 'matched',
    });
    expect(provider.writes).toHaveLength(1);

    const second = await savePlatformAdminFeatureDraft(database, {
      userId: id.admin,
      connectionId: id.connection,
      featureKey: 'app.provider_rewards',
      expectedRevision: first.revision,
      document: {
        patch: { display_title: 'Approved rewards' },
        assets: { bannerImageAssetIds: [] },
        syndicationIntents: [
          {
            syndicationId: id.syndication,
            action: 'update',
            status: 'inactive',
          },
        ],
      },
      requestId: 'mensa-admin-syndication-status-draft',
    });
    const version = await approvePlatformAdminFeatureDraft(database, {
      userId: id.admin,
      connectionId: id.connection,
      featureKey: 'app.provider_rewards',
      expectedRevision: second.revision,
      reason: 'Approved the reversible existing syndication status change.',
      confirmed: true,
      requestId: 'mensa-admin-syndication-status-approve',
    });
    const result = await executePlatformAdminSyndicationCommand(
      database,
      {
        userId: id.admin,
        connectionId: id.connection,
        featureKey: 'app.provider_rewards',
        versionId: version.versionId,
        syndicationId: id.syndication,
        idempotencyKey: '98300000-0000-4000-8000-000000000003',
        requestId: 'mensa-admin-syndication-status',
      },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(result).toMatchObject({
      commandKind: 'admin_feature_syndication_update',
      status: 'succeeded',
      reconciliationStatus: 'matched',
    });
  });

  it('stages privately, scans, pins, and reconciles a feature image', async () => {
    const provider = fakeAdminProvider();
    const storage = memoryAssetStorage();
    const scanner: ConfigurationAssetScannerPort = {
      async scan() {
        return { clean: true, evidenceReference: 'scanner:m03:clean' };
      },
    };
    const bytes = Uint8Array.from(
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64'
      )
    );
    const asset = await stagePlatformAdminFeatureAsset(
      database,
      {
        userId: id.admin,
        connectionId: id.connection,
        featureKey: 'app.provider_rewards',
        purpose: 'display_icon',
        fileName: 'provider-rewards.png',
        contentType: 'image/png',
        bytes,
        requestId: 'mensa-admin-asset-stage',
      },
      { storage, scanner, flagEnabled: () => true }
    );
    expect(asset).toMatchObject({
      status: 'ready',
      scanStatus: 'clean',
      providerUrl: null,
      width: 1,
      height: 1,
    });
    const draft = await savePlatformAdminFeatureDraft(database, {
      userId: id.admin,
      connectionId: id.connection,
      featureKey: 'app.provider_rewards',
      expectedRevision: 3,
      document: {
        patch: { display_title: 'Approved rewards' },
        assets: {
          displayIconAssetId: asset.assetId,
          bannerImageAssetIds: [],
        },
        syndicationIntents: [],
      },
      requestId: 'mensa-admin-asset-draft',
    });
    const version = await approvePlatformAdminFeatureDraft(database, {
      userId: id.admin,
      connectionId: id.connection,
      featureKey: 'app.provider_rewards',
      expectedRevision: draft.revision,
      reason: 'Approved the scanned private display icon for publication.',
      confirmed: true,
      requestId: 'mensa-admin-asset-approve',
    });
    const result = await publishPlatformAdminFeatureAsset(
      database,
      {
        userId: id.admin,
        connectionId: id.connection,
        featureKey: 'app.provider_rewards',
        versionId: version.versionId,
        assetId: asset.assetId,
        idempotencyKey: '98300000-0000-4000-8000-000000000004',
        requestId: 'mensa-admin-asset-publish',
      },
      { storage, ports: provider.ports, flagEnabled: () => true }
    );
    expect(result).toMatchObject({
      commandKind: 'admin_feature_asset_publish',
      status: 'succeeded',
      reconciliationStatus: 'matched',
    });
    const rows = await client.query<{
      status: string;
      provider_url: string | null;
    }>(`
      select status, provider_url
        from internal.provider_feature_assets
       where id = '${asset.assetId}'
    `);
    expect(rows.rows[0]).toEqual({
      status: 'published',
      provider_url: 'https://assets.mcards.test/admin-display-icon.png',
    });
  });

  it('removes only an approved existing banner and replays safely', async () => {
    const provider = fakeAdminProvider({ includeBanner: true });
    const draft = await savePlatformAdminFeatureDraft(database, {
      userId: id.admin,
      connectionId: id.connection,
      featureKey: 'app.provider_rewards',
      expectedRevision: 4,
      document: {
        patch: { display_title: 'Approved rewards' },
        assets: {
          bannerImageAssetIds: [],
          bannerImageRemovalIds: [id.banner],
        },
        syndicationIntents: [],
      },
      requestId: 'mensa-admin-banner-remove-draft',
    });
    const version = await approvePlatformAdminFeatureDraft(database, {
      userId: id.admin,
      connectionId: id.connection,
      featureKey: 'app.provider_rewards',
      expectedRevision: draft.revision,
      reason: 'Approved removal of the reviewed existing provider banner.',
      confirmed: true,
      requestId: 'mensa-admin-banner-remove-approve',
    });
    const commandInput = {
      userId: id.admin,
      connectionId: id.connection,
      featureKey: 'app.provider_rewards',
      versionId: version.versionId,
      bannerImageId: id.banner,
      idempotencyKey: '98300000-0000-4000-8000-000000000005',
      requestId: 'mensa-admin-banner-remove',
    };
    const result = await removePlatformAdminFeatureBanner(
      database,
      commandInput,
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(result).toMatchObject({
      commandKind: 'admin_feature_asset_remove',
      status: 'succeeded',
      reconciliationStatus: 'matched',
      dispatchCount: 1,
    });
    expect(provider.writes.at(-1)).toMatchObject({
      operationKey: mensaAdminOperations.removeBannerImage.key,
      request: {},
    });
    const replay = await removePlatformAdminFeatureBanner(
      database,
      { ...commandInput, requestId: 'mensa-admin-banner-remove-replay' },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(replay.commandId).toBe(result.commandId);
    expect(provider.writes).toHaveLength(1);
  });

  it('records ambiguous timeout recovery without dispatching twice', async () => {
    const provider = fakeAdminProvider({ patchTimeoutBeforeApply: true });
    const draft = await savePlatformAdminFeatureDraft(database, {
      userId: id.admin,
      connectionId: id.connection,
      featureKey: 'app.provider_rewards',
      expectedRevision: 5,
      document: {
        patch: { display_title: 'Operator recovered title' },
        assets: { bannerImageAssetIds: [], bannerImageRemovalIds: [] },
        syndicationIntents: [],
      },
      requestId: 'mensa-admin-ambiguous-draft',
    });
    const version = await approvePlatformAdminFeatureDraft(database, {
      userId: id.admin,
      connectionId: id.connection,
      featureKey: 'app.provider_rewards',
      expectedRevision: draft.revision,
      reason: 'Approved the feature patch for ambiguity recovery exercise.',
      confirmed: true,
      requestId: 'mensa-admin-ambiguous-approve',
    });
    const result = await publishPlatformAdminFeaturePatch(
      database,
      {
        userId: id.admin,
        connectionId: id.connection,
        featureKey: 'app.provider_rewards',
        versionId: version.versionId,
        idempotencyKey: '98300000-0000-4000-8000-000000000006',
        requestId: 'mensa-admin-ambiguous-publish',
      },
      { ports: provider.ports, flagEnabled: () => true }
    );
    expect(result).toMatchObject({
      status: 'ambiguous',
      reconciliationStatus: 'divergent',
      dispatchCount: 1,
    });
    const recovered = await recordProviderCommandManualReconciliation(
      database,
      {
        userId: id.admin,
        commandId: result.commandId,
        outcome: 'matched',
        evidenceReference: 'provider-console:feature-verified',
        reason: 'Operator verified the approved feature state at the provider.',
        requestId: 'mensa-admin-ambiguous-reconcile',
      }
    );
    expect(recovered).toMatchObject({
      status: 'reconciled',
      reconciliationStatus: 'matched',
    });
    const recoveryReplay = await recordProviderCommandManualReconciliation(
      database,
      {
        userId: id.admin,
        commandId: result.commandId,
        outcome: 'matched',
        evidenceReference: 'provider-console:feature-verified',
        reason: 'Operator verified the approved feature state at the provider.',
        requestId: 'mensa-admin-ambiguous-reconcile-replay',
      }
    );
    expect(recoveryReplay).toEqual(recovered);
    await expect(
      recordProviderCommandManualReconciliation(database, {
        userId: id.admin,
        commandId: result.commandId,
        outcome: 'divergent',
        evidenceReference: 'provider-console:changed-result',
        reason: 'Attempted to replace a completed reconciliation outcome.',
        requestId: 'mensa-admin-ambiguous-reconcile-conflict',
      })
    ).rejects.toMatchObject({
      code: 'provider_command_reconciliation_state_conflict',
    });
    expect(provider.writes).toHaveLength(1);
    const publication = await client.query<{
      version_id: string;
      command_id: string;
    }>(`
      select version_id, command_id
        from internal.provider_feature_publications
       where connection_id = '${id.connection}'
         and feature_key = 'app.provider_rewards'
    `);
    expect(publication.rows[0]).toEqual({
      version_id: version.versionId,
      command_id: result.commandId,
    });
  });

  it('denies an unrelated local actor before provider I/O', async () => {
    const versions = await client.query<{ id: string }>(`
      select id
        from internal.provider_feature_versions
       where connection_id = '${id.connection}'
         and feature_key = 'app.provider_rewards'
       order by version desc
       limit 1
    `);
    const provider = fakeAdminProvider();
    await expect(
      publishPlatformAdminFeaturePatch(
        database,
        {
          userId: id.outsider,
          connectionId: id.connection,
          featureKey: 'app.provider_rewards',
          versionId: versions.rows[0]!.id,
          idempotencyKey: '98300000-0000-4000-8000-000000000007',
          requestId: 'mensa-admin-outsider',
        },
        { ports: provider.ports, flagEnabled: () => true }
      )
    ).rejects.toBeInstanceOf(RequestAccessDeniedError);
    expect(provider.writes).toHaveLength(0);
  });

  it('rejects a cross-feature provider response before dispatch', async () => {
    const versions = await client.query<{ id: string }>(`
      select id
        from internal.provider_feature_versions
       where connection_id = '${id.connection}'
         and feature_key = 'app.provider_rewards'
       order by version desc
       limit 1
    `);
    const provider = fakeAdminProvider({ wrongFeatureIdentity: true });
    await expect(
      publishPlatformAdminFeaturePatch(
        database,
        {
          userId: id.admin,
          connectionId: id.connection,
          featureKey: 'app.provider_rewards',
          versionId: versions.rows[0]!.id,
          idempotencyKey: '98300000-0000-4000-8000-000000000008',
          requestId: 'mensa-admin-cross-feature',
        },
        { ports: provider.ports, flagEnabled: () => true }
      )
    ).rejects.toMatchObject({ code: 'provider_feature_identity_mismatch' });
    expect(provider.writes).toHaveLength(0);
  });
});

function fakeAdminProvider(
  options: {
    includeBanner?: boolean;
    patchTimeoutBeforeApply?: boolean;
    wrongFeatureIdentity?: boolean;
  } = {}
): {
  ports: MCardsProviderPorts;
  writes: Array<{ operationKey: string; request: unknown }>;
} {
  const feature: Record<string, unknown> & {
    feature_uuid: string;
    display_title: string;
    unrestricted: boolean;
  } = {
    feature_uuid: options.wrongFeatureIdentity
      ? '68300000-0000-4000-8000-000000000099'
      : id.feature,
    display_title: 'Rewards',
    display_subtitle: null,
    display_description: null,
    status: 'active',
    category: 'rewards',
    type: 'offers',
    unrestricted: false,
    display_icon_url: null,
  };
  const syndication = {
    syndication_uuid: id.syndication,
    feature_uuid: id.feature,
    business_uuid: id.marketer,
    business_name: 'Mapped Marketer',
    assignment_mode: 'selected_distributors',
    status: 'active',
  };
  const banners = options.includeBanner
    ? [
        {
          uuid: id.banner,
          url: 'https://assets.mcards.test/existing-banner.png',
        },
      ]
    : [];
  const writes: Array<{ operationKey: string; request: unknown }> = [];
  const admin: AdminV1Port = {
    family: 'admin',
    async read<T>(
      operation: ProviderOperation<T>,
      input: ProviderReadInput
    ): Promise<ProviderResponse<T>> {
      let data: unknown;
      if (operation.key === distributionOperations.adminFeature.key) {
        data = feature;
      } else if (operation.key === distributionOperations.adminFeatures.key) {
        data = { features: [feature], pagination: page(1) };
      } else if (
        operation.key === distributionOperations.adminBannerImages.key
      ) {
        data = { banner_images: banners };
      } else if (
        operation.key === distributionOperations.adminSyndications.key
      ) {
        data = { syndications: [syndication] };
      } else if (operation.key === distributionOperations.adminMarketers.key) {
        data = {
          marketers: [{ uuid: id.marketer, name: 'Mapped Marketer' }],
          pagination: page(1),
        };
      } else {
        throw new Error(`Unexpected Admin read ${operation.key}`);
      }
      return {
        data: operation.responseSchema.parse(data),
        evidence: evidence(operation.key, input, 'admin-read'),
      };
    },
    async write<TRequest, TResponse>(
      operation: ProviderWriteOperation<TRequest, TResponse>,
      input: ProviderWriteInput<TRequest>
    ): Promise<ProviderResponse<TResponse>> {
      writes.push({ operationKey: operation.key, request: input.request });
      let data: unknown;
      if (operation.key === mensaAdminOperations.patchFeature.key) {
        if (options.patchTimeoutBeforeApply) {
          throw new MCardsProviderError({
            code: 'request_timeout',
            message: 'Provider write outcome is unknown',
            retryable: true,
            evidence: evidence(operation.key, input, 'admin-write-timeout'),
          });
        }
        Object.assign(feature, input.request);
        data = { feature };
      } else if (operation.key === mensaAdminOperations.createFeature.key) {
        Object.assign(feature, input.request);
        data = { feature };
      } else if (
        operation.key === mensaAdminOperations.updateSyndication.key
      ) {
        const request = input.request as {
          status?: string;
          assignment_mode?: string;
        };
        Object.assign(syndication, {
          ...(request.status ? { status: request.status } : {}),
          ...(request.assignment_mode
            ? { assignment_mode: request.assignment_mode }
            : {}),
        });
        data = { syndication };
      } else if (
        operation.key === mensaAdminOperations.uploadDisplayIcon.key
      ) {
        const url = 'https://assets.mcards.test/admin-display-icon.png';
        feature.display_icon_url = url;
        data = { url };
      } else if (
        operation.key === mensaAdminOperations.removeBannerImage.key
      ) {
        const bannerImageId = input.pathParameters?.banner_image_uuid;
        const index = banners.findIndex(({ uuid }) => uuid === bannerImageId);
        if (index >= 0) banners.splice(index, 1);
        data = null;
      } else {
        throw new Error(`Unexpected Admin write ${operation.key}`);
      }
      return {
        data: operation.responseSchema.parse(data),
        evidence: evidence(operation.key, input, 'admin-write'),
      };
    },
  };
  const marketer: MarketerV1Port = {
    family: 'marketer',
    async read<T>(
      operation: ProviderOperation<T>,
      input: ProviderReadInput
    ): Promise<ProviderResponse<T>> {
      let data: unknown;
      if (operation.key === distributionOperations.marketerAssignments.key) {
        data = {
          assignments: [
            {
              assignment_uuid: id.assignment,
              syndication_uuid: id.syndication,
              distributor_uuid: id.distributor,
              distributor_name: 'Downstream Distributor',
              card_assignment_mode: 'selected_cards',
              status: 'active',
            },
          ],
          pagination: page(1),
        };
      } else if (
        operation.key === distributionOperations.assignmentCards.key
      ) {
        data = {
          cards: [
            {
              distributor_card_uuid: id.card,
              distributor_card_name: 'Downstream Card',
              status: 'active',
            },
          ],
        };
      } else {
        throw new Error(`Unexpected Marketer read ${operation.key}`);
      }
      return {
        data: operation.responseSchema.parse(data),
        evidence: evidence(operation.key, input, 'marketer-read'),
      };
    },
    async write<TRequest, TResponse>(
      operation: ProviderWriteOperation<TRequest, TResponse>
    ): Promise<ProviderResponse<TResponse>> {
      throw new Error(`Unexpected Marketer write ${operation.key}`);
    },
  };
  return {
    ports: { ...createMCardsProviderPorts(), admin, marketer },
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

function page(count: number) {
  return {
    page: 1,
    per_page: 100,
    count,
    total_count: count,
  };
}

function evidence(
  operationKey: string,
  input: { connection: { id: string }; correlationId: string },
  providerRequestId: string
): ProviderRequestEvidence {
  return {
    operationKey,
    connectionId: input.connection.id,
    environment: 'uat',
    correlationId: input.correlationId,
    providerRequestId,
    attemptedAt: '2026-07-29T00:00:00.000Z',
    succeededAt: '2026-07-29T00:00:00.010Z',
    attempts: 1,
    rateLimit: {
      limit: null,
      remaining: null,
      resetAt: null,
      retryAfterSeconds: null,
    },
  };
}
