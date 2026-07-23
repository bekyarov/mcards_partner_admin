import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  authorizePermission,
  RequestAccessDeniedError,
} from '../../modules/identity-access/domain/authorization';
import { resolveRequestContext } from '../../modules/identity-access/application/request-context';
import {
  decideDistributorTransfer,
  executeScheduledDistributorTransfer,
  loadDistributorTransferHistory,
  loadPlatformTransferManagement,
  markScheduledDistributorTransferFailed,
  overrideDistributorTransfer,
  requestDistributorTransfer,
  resolveTransferReconciliation,
} from '../../modules/organizations';
import {
  assertProviderWritesAllowed,
  ProviderWritesBlockedError,
} from '../../modules/integrations-mcards';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  sourcePartner: 'a5000000-0000-4000-8000-000000000001',
  targetPartner: 'a5000000-0000-4000-8000-000000000002',
  distributor: 'd5000000-0000-4000-8000-000000000001',
  sourceOwner: 'c5000000-0000-4000-8000-000000000001',
  targetOwner: 'c5000000-0000-4000-8000-000000000002',
  distributorOwner: 'c5000000-0000-4000-8000-000000000003',
  platformAdmin: 'c5000000-0000-4000-8000-000000000004',
  platformSupport: 'c5000000-0000-4000-8000-000000000005',
  blockedDistributor: 'd5000000-0000-4000-8000-000000000002',
};

let client: Awaited<ReturnType<typeof createMigratedTestDatabase>>['client'];
let database: Database;
let firstTransferId: string;

beforeAll(async () => {
  const testDatabase = await createMigratedTestDatabase();
  client = testDatabase.client;
  database = testDatabase.database as unknown as Database;
  await syncSystemAuthorizationCatalog(database);
  await client.exec(`
    insert into identity.users (id, email, identity_status)
    values
      ('${id.sourceOwner}', 'source-owner@example.test', 'active'),
      ('${id.targetOwner}', 'target-owner@example.test', 'active'),
      ('${id.distributorOwner}', 'distributor-owner@example.test', 'active'),
      ('${id.platformAdmin}', 'transfer-platform@example.test', 'active'),
      ('${id.platformSupport}', 'transfer-support@example.test', 'active');

    insert into app.organizations (id, type, name, slug)
    values
      ('${id.sourcePartner}', 'partner', 'Source Agency', 'source-agency'),
      ('${id.targetPartner}', 'partner', 'Target Agency', 'target-agency'),
      ('${id.distributor}', 'distributor', 'Stable Distributor', 'stable-distributor');

    insert into app.organization_relationships (
      id, type, parent_organization_id, child_organization_id, status, valid_from
    ) values (
      'e5000000-0000-4000-8000-000000000001', 'governs',
      '${id.sourcePartner}', '${id.distributor}', 'active', '2026-01-01'
    );

    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values
      ('b5000000-0000-4000-8000-000000000001', '${id.sourceOwner}', '${id.sourcePartner}', 'active', '2026-01-01'),
      ('b5000000-0000-4000-8000-000000000002', '${id.targetOwner}', '${id.targetPartner}', 'active', '2026-01-01'),
      ('b5000000-0000-4000-8000-000000000003', '${id.distributorOwner}', '${id.distributor}', 'active', '2026-01-01');
    insert into app.membership_roles (membership_id, role_template_id)
    values
      ('b5000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001'),
      ('b5000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001'),
      ('b5000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001');
    insert into app.membership_access_scopes (membership_id, scope_type)
    values
      ('b5000000-0000-4000-8000-000000000001', 'all_governed'),
      ('b5000000-0000-4000-8000-000000000002', 'all_governed'),
      ('b5000000-0000-4000-8000-000000000003', 'organization_only');

    insert into app.platform_memberships (id, user_id, status, valid_from)
    values
      ('f5000000-0000-4000-8000-000000000001', '${id.platformAdmin}', 'active', '2026-01-01'),
      ('f5000000-0000-4000-8000-000000000002', '${id.platformSupport}', 'active', '2026-01-01');
    insert into app.platform_membership_roles (
      platform_membership_id, role_template_id
    ) values
      ('f5000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
      ('f5000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002');

    insert into app.feature_catalog (key, name, category)
    values
      ('app.retain', 'Retained feature', 'app'),
      ('app.revoke', 'Revoked feature', 'app'),
      ('app.inherit', 'Inherited feature', 'app'),
      ('app.review', 'Review feature', 'app');

    insert into app.entitlement_grants (
      id, subject_organization_id, feature_key, source_kind,
      source_organization_id, source_reference, status, transfer_behavior,
      valid_from, constraint_hash, constraints
    ) values
      ('15000000-0000-4000-8000-000000000001', '${id.distributor}', 'app.retain', 'platform', null, 'platform:retain', 'active', 'retain', '2026-01-01', repeat('a', 64), '{}'),
      ('15000000-0000-4000-8000-000000000002', '${id.distributor}', 'app.revoke', 'partner', '${id.sourcePartner}', 'source:revoke', 'active', 'revoke', '2026-01-01', repeat('b', 64), '{}'),
      ('15000000-0000-4000-8000-000000000003', '${id.distributor}', 'app.inherit', 'partner', '${id.sourcePartner}', 'source:inherit', 'active', 'inherit_from_target', '2026-01-01', repeat('c', 64), '{"limit":1}'),
      ('15000000-0000-4000-8000-000000000004', '${id.distributor}', 'app.review', 'distributor', '${id.distributor}', 'distributor:review', 'active', 'requires_review', '2026-01-01', repeat('d', 64), '{}'),
      ('15000000-0000-4000-8000-000000000005', '${id.targetPartner}', 'app.inherit', 'platform', null, 'platform:target-inherit', 'active', 'retain', '2026-01-01', repeat('e', 64), '{"limit":5}');

    insert into internal.external_connections (
      id, provider, environment, name, status, api_base_url,
      credential_reference, capabilities, health_status
    ) values (
      '65000000-0000-4000-8000-000000000001', 'mcards', 'uat',
      'Transfer test connection', 'active', 'https://staging-us.mcards.com',
      'env:MCARDS_TEST_TOKEN', '[]', 'healthy'
    );
    insert into internal.mcards_mapping_sets (
      id, distributor_organization_id, connection_id, version, status,
      association_confirmed, confirmed_by_user_id, confirmed_at,
      last_validated_at, validation_summary, activated_by_user_id, activated_at
    ) values (
      '65000000-0000-4000-8000-000000000002', '${id.distributor}',
      '65000000-0000-4000-8000-000000000001', 1, 'draft', true,
      '${id.platformAdmin}', current_timestamp, current_timestamp, '{"valid":true}',
      '${id.platformAdmin}', current_timestamp
    );
    insert into internal.external_mappings (
      id, mapping_set_id, resource_type, external_id, is_primary
    ) values
      ('65000000-0000-4000-8000-000000000003', '65000000-0000-4000-8000-000000000002', 'distributor', '65000000-0000-4000-8000-000000000004', false),
      ('65000000-0000-4000-8000-000000000005', '65000000-0000-4000-8000-000000000002', 'distributor_card', '65000000-0000-4000-8000-000000000006', true);
    update internal.mcards_mapping_sets
       set status = 'active'
     where id = '65000000-0000-4000-8000-000000000002';
    insert into app.distributor_launches (
      distributor_organization_id, state, active_mapping_set_id,
      readiness_status, readiness_version, readiness_run_id,
      readiness_checked_at, readiness_checked_by_user_id,
      live_at, live_by_user_id
    ) values (
      '${id.distributor}', 'live', '65000000-0000-4000-8000-000000000002',
      'ready', 1, '65000000-0000-4000-8000-000000000007',
      current_timestamp, '${id.platformAdmin}', current_timestamp, '${id.platformAdmin}'
    );
  `);
}, 30_000);

afterAll(async () => {
  await client.close();
});

describe('atomic Distributor governance transfer', () => {
  it('preserves stable ownership while changing inherited access and entitlements', async () => {
    const requested = await requestDistributorTransfer(database, {
      userId: id.sourceOwner,
      sourcePartnerOrganizationId: id.sourcePartner,
      targetPartnerOrganizationId: id.targetPartner,
      distributorOrganizationId: id.distributor,
      reason: 'Move the stable program to its new governing Agency.',
      sourceRetainsHistoricalAccess: true,
      targetReceivesFullHistory: false,
      idempotencyKey: '55000000-0000-4000-8000-000000000001',
      requestId: 'transfer-request',
    });
    firstTransferId = requested.transferId;
    await expect(
      requestDistributorTransfer(database, {
        userId: id.sourceOwner,
        sourcePartnerOrganizationId: id.sourcePartner,
        targetPartnerOrganizationId: id.targetPartner,
        distributorOrganizationId: id.distributor,
        sourceRetainsHistoricalAccess: true,
        targetReceivesFullHistory: false,
        idempotencyKey: '55000000-0000-4000-8000-000000000002',
        requestId: 'transfer-overlap',
      })
    ).rejects.toThrow(/open transfer/);

    await decideDistributorTransfer(database, {
      userId: id.sourceOwner,
      partnerOrganizationId: id.sourcePartner,
      transferId: requested.transferId,
      action: 'approve',
      idempotencyKey: '55000000-0000-4000-8000-000000000003',
      requestId: 'transfer-source-approve',
    });
    const completed = await decideDistributorTransfer(database, {
      userId: id.targetOwner,
      partnerOrganizationId: id.targetPartner,
      transferId: requested.transferId,
      action: 'approve',
      idempotencyKey: '55000000-0000-4000-8000-000000000004',
      requestId: 'transfer-target-approve',
    });
    expect(completed.status).toBe('completed');

    const relationships = await client.query<{
      id: string;
      parent_organization_id: string;
      status: string;
      valid_from: Date;
      valid_until: Date | null;
    }>(`
      select id, parent_organization_id, status, valid_from, valid_until
        from app.organization_relationships
       where child_organization_id = '${id.distributor}'
       order by valid_from
    `);
    expect(relationships.rows).toHaveLength(2);
    expect(relationships.rows[0]).toMatchObject({
      parent_organization_id: id.sourcePartner,
      status: 'ended',
    });
    expect(relationships.rows[1]).toMatchObject({
      parent_organization_id: id.targetPartner,
      status: 'active',
      valid_until: null,
    });
    expect(relationships.rows[0]!.valid_until?.getTime()).toBe(
      relationships.rows[1]!.valid_from.getTime()
    );

    await expect(
      resolveRequestContext(database, {
        userId: id.sourceOwner,
        selectedOrganizationId: id.distributor,
      })
    ).rejects.toBeInstanceOf(RequestAccessDeniedError);
    const targetContext = await resolveRequestContext(database, {
      userId: id.targetOwner,
      selectedOrganizationId: id.distributor,
    });
    expect(
      authorizePermission(targetContext, 'distributor.organization.read').path
    ).toBe('inherited');
    const directContext = await resolveRequestContext(database, {
      userId: id.distributorOwner,
      selectedOrganizationId: id.distributor,
    });
    expect(
      authorizePermission(directContext, 'distributor.organization.read').path
    ).toBe('direct');

    const grants = await client.query<{
      feature_key: string;
      source_organization_id: string | null;
      source_reference: string;
      status: string;
      constraints: Record<string, unknown>;
    }>(`
      select feature_key, source_organization_id, source_reference, status, constraints
        from app.entitlement_grants
       where subject_organization_id = '${id.distributor}'
       order by feature_key, created_at
    `);
    expect(
      grants.rows.find(({ feature_key }) => feature_key === 'app.retain')
    ).toMatchObject({ status: 'active' });
    expect(
      grants.rows.find(({ feature_key }) => feature_key === 'app.revoke')
    ).toMatchObject({ status: 'revoked' });
    expect(
      grants.rows.filter(({ feature_key }) => feature_key === 'app.inherit')
    ).toEqual([
      expect.objectContaining({ status: 'revoked' }),
      expect.objectContaining({
        status: 'active',
        source_organization_id: id.targetPartner,
        constraints: { limit: 5 },
      }),
    ]);
    expect(
      grants.rows.find(({ feature_key }) => feature_key === 'app.review')
    ).toMatchObject({ status: 'pending_review' });

    await expect(
      assertProviderWritesAllowed(database, id.distributor)
    ).rejects.toBeInstanceOf(ProviderWritesBlockedError);
    await resolveTransferReconciliation(database, {
      userId: id.platformAdmin,
      transferId: requested.transferId,
      component: 'entitlements',
      reason: 'Commercial owner approved the pending Distributor entitlement.',
      evidenceReference: 'change-control:ENT-5001',
      idempotencyKey: '55000000-0000-4000-8000-000000000005',
      requestId: 'transfer-entitlement-resolved',
    });
    for (const [component, suffix] of [
      ['mappings', '006'],
      ['provider_credentials', '007'],
      ['launch_state', '008'],
    ] as const) {
      await resolveTransferReconciliation(database, {
        userId: id.platformAdmin,
        transferId: requested.transferId,
        component,
        reason: `Verified ${component} after the governance change.`,
        evidenceReference: `change-control:TR-${suffix}`,
        idempotencyKey: `55000000-0000-4000-8000-000000000${suffix}`,
        requestId: `transfer-${component}-resolved`,
      });
    }
    await expect(
      assertProviderWritesAllowed(database, id.distributor)
    ).resolves.toBeUndefined();

    const integrationState = await client.query<{
      mapping_status: string;
      launch_state: string;
      readiness_status: string;
    }>(`
      select mapping.status as mapping_status,
             launch.state as launch_state,
             launch.readiness_status
        from internal.mcards_mapping_sets mapping
        join app.distributor_launches launch
          on launch.active_mapping_set_id = mapping.id
       where mapping.id = '65000000-0000-4000-8000-000000000002'
    `);
    expect(integrationState.rows[0]).toEqual({
      mapping_status: 'degraded',
      launch_state: 'mapping_required',
      readiness_status: 'unknown',
    });

    const distributorHistory = await loadDistributorTransferHistory(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      requestId: 'transfer-distributor-history',
    });
    expect(distributorHistory.transfers[0]).toMatchObject({
      id: requested.transferId,
      status: 'completed',
      reconciliationStatus: 'resolved',
    });
    const supportHistory = await loadPlatformTransferManagement(database, {
      userId: id.platformSupport,
      requestId: 'transfer-support-history',
    });
    expect(supportHistory.canOverride).toBe(false);
    expect(supportHistory.transfers[0]?.id).toBe(requested.transferId);

    const durable = await client.query<{
      snapshots: number;
      active_relationships: number;
      direct_memberships: number;
    }>(`
      select
        (select count(*)::int from app.transfer_execution_snapshots where transfer_id = '${requested.transferId}') as snapshots,
        (select count(*)::int from app.organization_relationships where child_organization_id = '${id.distributor}' and status = 'active') as active_relationships,
        (select count(*)::int from app.organization_memberships where organization_id = '${id.distributor}' and user_id = '${id.distributorOwner}') as direct_memberships
    `);
    expect(durable.rows[0]).toEqual({
      snapshots: 1,
      active_relationships: 1,
      direct_memberships: 1,
    });
    await expect(
      client.exec(`
        update app.organization_relationships
           set parent_organization_id = '${id.targetPartner}'
         where id = 'e5000000-0000-4000-8000-000000000001'
      `)
    ).rejects.toThrow(/immutable/);
  });

  it('recovers a failed scheduled execution without duplicating governance', async () => {
    const scheduledFor = new Date(Date.now() + 10 * 60 * 1_000);
    const requested = await requestDistributorTransfer(database, {
      userId: id.targetOwner,
      sourcePartnerOrganizationId: id.targetPartner,
      targetPartnerOrganizationId: id.sourcePartner,
      distributorOrganizationId: id.distributor,
      scheduledFor,
      sourceRetainsHistoricalAccess: true,
      targetReceivesFullHistory: false,
      idempotencyKey: '55000000-0000-4000-8000-000000000020',
      requestId: 'transfer-two-request',
    });
    await decideDistributorTransfer(database, {
      userId: id.targetOwner,
      partnerOrganizationId: id.targetPartner,
      transferId: requested.transferId,
      action: 'approve',
      idempotencyKey: '55000000-0000-4000-8000-000000000021',
      requestId: 'transfer-two-source-approve',
    });
    await expect(
      decideDistributorTransfer(database, {
        userId: id.sourceOwner,
        partnerOrganizationId: id.sourcePartner,
        transferId: requested.transferId,
        action: 'approve',
        idempotencyKey: '55000000-0000-4000-8000-000000000022',
        requestId: 'transfer-two-target-approve',
      })
    ).resolves.toMatchObject({ status: 'scheduled' });
    await markScheduledDistributorTransferFailed(database, {
      transferId: requested.transferId,
      targetPartnerOrganizationId: id.sourcePartner,
      requestId: 'transfer-two-worker-failed',
      errorCode: 'simulated_downstream_failure',
    });
    await expect(
      overrideDistributorTransfer(database, {
        userId: id.platformAdmin,
        transferId: requested.transferId,
        action: 'retry',
        reason: 'The simulated dependency is healthy and preflight is clean.',
        idempotencyKey: '55000000-0000-4000-8000-000000000023',
        requestId: 'transfer-two-retry',
      })
    ).resolves.toMatchObject({ status: 'scheduled' });
    await expect(
      executeScheduledDistributorTransfer(database, {
        transferId: requested.transferId,
        targetPartnerOrganizationId: id.sourcePartner,
        requestId: 'transfer-two-execute',
      })
    ).resolves.toEqual({ status: 'completed' });
    await expect(
      executeScheduledDistributorTransfer(database, {
        transferId: requested.transferId,
        targetPartnerOrganizationId: id.sourcePartner,
        requestId: 'transfer-two-execute-replay',
      })
    ).resolves.toEqual({ status: 'completed' });

    const result = await client.query<{
      active_relationships: number;
      completed_transfers: number;
      snapshots: number;
    }>(`
      select
        (select count(*)::int from app.organization_relationships where child_organization_id = '${id.distributor}' and status = 'active') as active_relationships,
        (select count(*)::int from app.distributor_transfers where id in ('${firstTransferId}', '${requested.transferId}') and status = 'completed') as completed_transfers,
        (select count(*)::int from app.transfer_execution_snapshots where transfer_id = '${requested.transferId}') as snapshots
    `);
    expect(result.rows[0]).toEqual({
      active_relationships: 1,
      completed_transfers: 2,
      snapshots: 1,
    });
  });

  it('blocks approval when an enabled feature requires transfer review', async () => {
    await client.exec(`
      insert into app.organizations (id, type, name, slug)
      values (
        '${id.blockedDistributor}', 'distributor',
        'Blocked Distributor', 'blocked-distributor'
      );
      insert into app.organization_relationships (
        id, type, parent_organization_id, child_organization_id, status, valid_from
      ) values (
        'e5000000-0000-4000-8000-000000000009', 'governs',
        '${id.sourcePartner}', '${id.blockedDistributor}', 'active', '2026-01-01'
      );
      insert into app.entitlement_grants (
        id, subject_organization_id, feature_key, source_kind,
        source_organization_id, source_reference, status, transfer_behavior,
        valid_from, constraint_hash, constraints
      ) values (
        '15000000-0000-4000-8000-000000000009',
        '${id.blockedDistributor}', 'app.review', 'partner',
        '${id.sourcePartner}', 'blocked:review', 'active',
        'requires_review', '2026-01-01', repeat('f', 64), '{}'
      );
      insert into app.distributor_features (
        distributor_organization_id, feature_key, enabled
      ) values ('${id.blockedDistributor}', 'app.review', true);
    `);
    const requested = await requestDistributorTransfer(database, {
      userId: id.sourceOwner,
      sourcePartnerOrganizationId: id.sourcePartner,
      targetPartnerOrganizationId: id.targetPartner,
      distributorOrganizationId: id.blockedDistributor,
      sourceRetainsHistoricalAccess: true,
      targetReceivesFullHistory: false,
      idempotencyKey: '55000000-0000-4000-8000-000000000010',
      requestId: 'blocked-transfer-request',
    });
    await decideDistributorTransfer(database, {
      userId: id.sourceOwner,
      partnerOrganizationId: id.sourcePartner,
      transferId: requested.transferId,
      action: 'approve',
      idempotencyKey: '55000000-0000-4000-8000-000000000011',
      requestId: 'blocked-transfer-source-approve',
    });
    await expect(
      decideDistributorTransfer(database, {
        userId: id.targetOwner,
        partnerOrganizationId: id.targetPartner,
        transferId: requested.transferId,
        action: 'approve',
        idempotencyKey: '55000000-0000-4000-8000-000000000012',
        requestId: 'blocked-transfer-target-approve',
      })
    ).rejects.toThrow(/preflight/);
    const state = await client.query<{
      transfer_status: string;
      governing_partner: string;
      snapshot_count: number;
    }>(`
      select
        (select status from app.distributor_transfers where id = '${requested.transferId}') as transfer_status,
        (select parent_organization_id from app.organization_relationships where child_organization_id = '${id.blockedDistributor}' and status = 'active') as governing_partner,
        (select count(*)::int from app.transfer_execution_snapshots where transfer_id = '${requested.transferId}') as snapshot_count
    `);
    expect(state.rows[0]).toEqual({
      transfer_status: 'source_approved',
      governing_partner: id.sourcePartner,
      snapshot_count: 0,
    });
    await expect(
      decideDistributorTransfer(database, {
        userId: id.sourceOwner,
        partnerOrganizationId: id.sourcePartner,
        transferId: requested.transferId,
        action: 'cancel',
        reason: 'Resolve the blocking feature before requesting again.',
        idempotencyKey: '55000000-0000-4000-8000-000000000013',
        requestId: 'blocked-transfer-cancel',
      })
    ).resolves.toMatchObject({ status: 'cancelled' });

    const rejectedRequest = await requestDistributorTransfer(database, {
      userId: id.sourceOwner,
      sourcePartnerOrganizationId: id.sourcePartner,
      targetPartnerOrganizationId: id.targetPartner,
      distributorOrganizationId: id.blockedDistributor,
      sourceRetainsHistoricalAccess: true,
      targetReceivesFullHistory: false,
      idempotencyKey: '55000000-0000-4000-8000-000000000014',
      requestId: 'rejected-transfer-request',
    });
    await expect(
      decideDistributorTransfer(database, {
        userId: id.sourceOwner,
        partnerOrganizationId: id.sourcePartner,
        transferId: rejectedRequest.transferId,
        action: 'reject',
        reason: 'Source governance review rejected the request.',
        idempotencyKey: '55000000-0000-4000-8000-000000000015',
        requestId: 'rejected-transfer-decision',
      })
    ).resolves.toMatchObject({ status: 'cancelled' });
  });
});
