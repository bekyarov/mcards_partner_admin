import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { and, eq } from 'drizzle-orm';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  currentActivityProjections,
  executeTransactionSyncScope,
  expireOperationalExports,
  generateOperationalExport,
  ingestProviderActivityFact,
  loadOperationalExport,
  loadPartnerOperationalPortfolio,
  operationalExports,
  providerActivityFacts,
  providerSyncRuns,
  reconcileProviderSnapshot,
  refreshDistributorMetrics,
  requestOperationalExport,
} from '../../modules/operational-data';
import { cardsPaymentOperations } from '../../modules/integrations-mcards';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  partnerBefore: 'a7600000-0000-4000-8000-000000000001',
  partnerAfter: 'a7600000-0000-4000-8000-000000000002',
  distributor: 'd7600000-0000-4000-8000-000000000001',
  owner: 'c7600000-0000-4000-8000-000000000001',
  outsider: 'c7600000-0000-4000-8000-000000000002',
  beforeOwner: 'c7600000-0000-4000-8000-000000000003',
  afterOwner: 'c7600000-0000-4000-8000-000000000004',
  connection: 'e7600000-0000-4000-8000-000000000001',
  scope: 'f7600000-0000-4000-8000-000000000001',
  card: '17600000-0000-4000-8000-000000000001',
  eventOne: '17600000-0000-4000-8000-000000000002',
  eventTwo: '17600000-0000-4000-8000-000000000003',
  eventThree: '17600000-0000-4000-8000-000000000004',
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
      ('${id.owner}', 'facts-owner@example.test', 'active'),
      ('${id.outsider}', 'facts-outsider@example.test', 'active'),
      ('${id.beforeOwner}', 'facts-before@example.test', 'active'),
      ('${id.afterOwner}', 'facts-after@example.test', 'active');
    insert into app.organizations (id, type, name, slug)
    values
      ('${id.partnerBefore}', 'partner', 'Before Agency', 'before-agency'),
      ('${id.partnerAfter}', 'partner', 'After Agency', 'after-agency'),
      ('${id.distributor}', 'distributor', 'Facts Distributor', 'facts-distributor');
    insert into app.organization_relationships (
      id, type, parent_organization_id, child_organization_id, status,
      valid_from, valid_until, ended_at
    ) values
      (
        '27600000-0000-4000-8000-000000000001', 'governs',
        '${id.partnerBefore}', '${id.distributor}', 'ended',
        '2026-01-01', '2026-07-15', '2026-07-15'
      ),
      (
        '27600000-0000-4000-8000-000000000002', 'governs',
        '${id.partnerAfter}', '${id.distributor}', 'active',
        '2026-07-15', null, null
      );
    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values
      (
        '37600000-0000-4000-8000-000000000001',
        '${id.owner}', '${id.distributor}', 'active', '2026-01-01'
      ),
      (
        '37600000-0000-4000-8000-000000000002',
        '${id.beforeOwner}', '${id.partnerBefore}', 'active', '2026-01-01'
      ),
      (
        '37600000-0000-4000-8000-000000000003',
        '${id.afterOwner}', '${id.partnerAfter}', 'active', '2026-01-01'
      );
    insert into app.membership_roles (membership_id, role_template_id)
    values
      (
        '37600000-0000-4000-8000-000000000001',
        '30000000-0000-4000-8000-000000000001'
      ),
      (
        '37600000-0000-4000-8000-000000000002',
        '20000000-0000-4000-8000-000000000001'
      ),
      (
        '37600000-0000-4000-8000-000000000003',
        '20000000-0000-4000-8000-000000000001'
      );
    insert into app.membership_access_scopes (membership_id, scope_type)
    values
      ('37600000-0000-4000-8000-000000000001', 'organization_only'),
      ('37600000-0000-4000-8000-000000000002', 'all_governed'),
      ('37600000-0000-4000-8000-000000000003', 'all_governed');
    insert into app.distributor_transfers (
      id, distributor_organization_id, source_partner_organization_id,
      target_partner_organization_id, source_relationship_id,
      completed_relationship_id, status, requested_by_user_id, requested_at,
      completed_at, reconciliation_status
    ) values (
      '47600000-0000-4000-8000-000000000001', '${id.distributor}',
      '${id.partnerBefore}', '${id.partnerAfter}',
      '27600000-0000-4000-8000-000000000001',
      '27600000-0000-4000-8000-000000000002',
      'completed', '${id.beforeOwner}', '2026-07-01', '2026-07-15',
      'not_started'
    );
    insert into app.transfer_history_policies (
      transfer_id, source_retains_historical_access,
      target_receives_full_history, effective_at
    ) values (
      '47600000-0000-4000-8000-000000000001', true, false, '2026-07-15'
    );
    insert into internal.external_connections (
      id, environment, name, status, api_base_url, credential_reference,
      capabilities, health_status
    ) values (
      '${id.connection}', 'uat', 'Facts UAT', 'active',
      'https://staging-us.mcards.com', 'env:MCARDS_FACTS_TEST_TOKEN',
      '["cards.read"]'::jsonb, 'healthy'
    );
    insert into internal.provider_sync_scopes (
      id, distributor_organization_id, connection_id, operation_key,
      resource_namespace, resource_external_id, polling_mode, status,
      watermark, lookback_seconds, max_window_seconds, max_pages_per_run
    ) values (
      '${id.scope}', '${id.distributor}', '${id.connection}',
      '${cardsPaymentOperations.cardTransactions.key}',
      'cards.cardholder_card', '${id.card}', 'updated_since', 'active',
      '2026-07-20T00:00:00Z', 3600, 2678400, 10
    );
  `);
});

afterAll(async () => {
  await client.close();
});

afterEach(() => {
  delete process.env.MCARDS_FACTS_TEST_TOKEN;
  vi.unstubAllGlobals();
});

describe('L06 append-only facts and current projections', () => {
  it('deduplicates replay, appends corrections, and preserves occurrence-time Agency attribution', async () => {
    const original = {
      distributorOrganizationId: id.distributor,
      connectionId: id.connection,
      operationKey: cardsPaymentOperations.cardTransactions.key,
      providerResourceNamespace: 'cards.cardholder_card',
      providerResourceId: id.card,
      providerEventId: id.eventOne,
      versionKey: '2026-07-10T10:00:00Z',
      occurredAt: new Date('2026-07-10T09:00:00Z'),
      providerUpdatedAt: new Date('2026-07-10T10:00:00Z'),
      observedAt: new Date('2026-07-10T10:05:00Z'),
      status: 'pending',
      amount: '12.50',
      currency: 'USD',
      safePayload: {
        category: 'purchase',
        email: 'must-not-be-stored@example.test',
      },
    };
    const first = await ingestProviderActivityFact(database, original);
    const replay = await ingestProviderActivityFact(database, original);
    const correction = await ingestProviderActivityFact(database, {
      ...original,
      versionKey: '2026-07-20T10:00:00Z',
      providerUpdatedAt: new Date('2026-07-20T10:00:00Z'),
      status: 'settled',
      amount: '11.75',
    });
    const lateOlderVersion = await ingestProviderActivityFact(database, {
      ...original,
      versionKey: '2026-07-05T10:00:00Z',
      providerUpdatedAt: new Date('2026-07-05T10:00:00Z'),
      observedAt: new Date('2026-07-22T10:00:00Z'),
      status: 'pending',
      amount: '99.00',
      factKind: 'late',
    });
    await ingestProviderActivityFact(database, {
      ...original,
      providerEventId: id.eventTwo,
      versionKey: '2026-07-20T11:00:00Z',
      occurredAt: new Date('2026-07-20T09:00:00Z'),
      providerUpdatedAt: new Date('2026-07-20T11:00:00Z'),
      status: 'settled',
      amount: '-4.25',
    });
    expect(first).toMatchObject({ inserted: true, projectionChanged: true });
    expect(replay).toMatchObject({ inserted: false, replay: true });
    expect(correction).toMatchObject({
      inserted: true,
      projectionChanged: true,
    });
    expect(lateOlderVersion).toMatchObject({
      inserted: true,
      projectionChanged: false,
    });
    const facts = await database
      .select()
      .from(providerActivityFacts)
      .orderBy(providerActivityFacts.observedAt);
    expect(facts).toHaveLength(4);
    expect(
      facts.find(({ id: factId }) => factId === first.factId)
        ?.attributedPartnerOrganizationId
    ).toBe(id.partnerBefore);
    expect(
      facts.find(({ id: factId }) => factId === correction.factId)?.factKind
    ).toBe('status_change');
    expect(
      facts.find(({ providerEventId }) => providerEventId === id.eventTwo)
        ?.attributedPartnerOrganizationId
    ).toBe(id.partnerAfter);
    expect(JSON.stringify(facts)).not.toContain('must-not-be-stored');
    const [projection] = await database
      .select()
      .from(currentActivityProjections)
      .where(
        and(
          eq(
            currentActivityProjections.distributorOrganizationId,
            id.distributor
          ),
          eq(currentActivityProjections.providerEventId, id.eventOne)
        )
      );
    expect(projection).toMatchObject({
      amount: '11.75',
      status: 'settled',
      currentFactId: correction.factId,
    });
    await expect(
      client.exec(
        `update analytics.provider_activity_facts set amount = '0' where id = '${first.factId}'`
      )
    ).rejects.toThrow('append-only');
    await expect(
      client.exec(
        `delete from analytics.provider_activity_facts where id = '${first.factId}'`
      )
    ).rejects.toThrow('append-only');
  });

  it('uses a bounded per-card updated_since stream and replays without duplicate facts', async () => {
    process.env.MCARDS_FACTS_TEST_TOKEN = 'Bearer test-only';
    const fetchMock = vi.fn(async (request: RequestInfo | URL) => {
      const url = new URL(String(request));
      expect(url.searchParams.get('updated_since')).toBeTruthy();
      expect(url.searchParams.get('per_page')).toBe('100');
      return Response.json({
        cardholder_card_transactions: [
          {
            cardholder_card_transaction_uuid: id.eventThree,
            transaction_title: 'Coffee',
            total_amount: 3.5,
            created_at: '2026-07-21T08:00:00Z',
            updated_at: '2026-07-21T08:01:00Z',
          },
        ],
        pagination: { count: 1, page: 1, per_page: 100, total_count: 1 },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const first = await executeTransactionSyncScope(database, {
      scopeId: id.scope,
      requestId: 'sync-first',
      now: new Date('2026-07-23T12:00:00Z'),
    });
    const second = await executeTransactionSyncScope(database, {
      scopeId: id.scope,
      requestId: 'sync-replay',
      now: new Date('2026-07-23T13:00:00Z'),
    });
    expect(first).toMatchObject({
      status: 'succeeded',
      insertedFactCount: 1,
      coverageComplete: true,
    });
    expect(second).toMatchObject({
      status: 'succeeded',
      insertedFactCount: 0,
      replayCount: 1,
    });
  });

  it('detects missing, extra, divergent, and malformed reconciliation records', async () => {
    const [run] = await database
      .insert(providerSyncRuns)
      .values({
        scopeId: id.scope,
        status: 'succeeded',
        requestId: 'reconcile-all-kinds',
        windowFrom: new Date('2026-07-01T00:00:00Z'),
        windowTo: new Date('2026-07-31T23:59:59Z'),
        coverageStatement: 'Fixture reconciliation window.',
        completedAt: new Date(),
      })
      .returning();
    const result = await reconcileProviderSnapshot(database, {
      syncRunId: run.id,
      distributorOrganizationId: id.distributor,
      connectionId: id.connection,
      operationKey: cardsPaymentOperations.cardTransactions.key,
      windowFrom: new Date('2026-07-01T00:00:00Z'),
      windowTo: new Date('2026-07-31T23:59:59Z'),
      providerRecords: [
        {
          providerEventId: id.eventOne,
          versionKey: 'different-version',
          amount: '999.00',
          currency: 'USD',
          status: 'settled',
        },
        {
          providerEventId: '17600000-0000-4000-8000-000000000099',
          versionKey: 'v1',
          amount: '1.00',
        },
        { malformedReason: 'provider item omitted its event identity' },
      ],
    });
    expect(result.findings).toEqual({
      missing: 1,
      extra: 2,
      divergent: 1,
      malformed: 1,
    });
  });

  it('refreshes declared metrics and produces bounded, masked, expiring asynchronous exports', async () => {
    const from = new Date('2026-07-01T00:00:00Z');
    const to = new Date('2026-07-31T23:59:59Z');
    await refreshDistributorMetrics(database, {
      distributorOrganizationId: id.distributor,
      from,
      to,
      refreshedAt: new Date('2026-07-23T14:00:00Z'),
    });
    const request = await requestOperationalExport(database, {
      userId: id.owner,
      ownerOrganizationId: id.distributor,
      audience: 'distributor',
      distributorOrganizationIds: [id.distributor],
      from,
      to,
      maxRows: 2,
      requestId: 'export-request',
      idempotencyKey: '57600000-0000-4000-8000-000000000001',
    });
    const replayedRequest = await requestOperationalExport(database, {
      userId: id.owner,
      ownerOrganizationId: id.distributor,
      audience: 'distributor',
      distributorOrganizationIds: [id.distributor],
      from,
      to,
      maxRows: 2,
      requestId: 'export-request-replay',
      idempotencyKey: '57600000-0000-4000-8000-000000000001',
    });
    expect(replayedRequest.id).toBe(request.id);
    const generated = await generateOperationalExport(database, {
      exportId: request.id,
      now: new Date('2026-07-23T14:00:00Z'),
    });
    expect(generated).toMatchObject({
      status: 'ready',
      rowCount: 2,
      truncated: true,
    });
    const loaded = await loadOperationalExport(database, {
      userId: id.owner,
      ownerOrganizationId: id.distributor,
      audience: 'distributor',
      exportId: request.id,
      requestId: 'export-read',
      now: new Date('2026-07-23T15:00:00Z'),
    });
    expect(loaded).toMatchObject({
      status: 'ready',
      piiMode: 'masked',
      truncated: true,
    });
    expect(loaded.artifact).toContain('provider_event_id_masked');
    expect(loaded.artifact).not.toContain(id.eventOne);
    await expect(
      loadOperationalExport(database, {
        userId: id.outsider,
        ownerOrganizationId: id.distributor,
        audience: 'distributor',
        exportId: request.id,
        requestId: 'export-outsider',
      })
    ).rejects.toThrow();
    const expired = await expireOperationalExports(
      database,
      new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
    );
    expect(expired).toContainEqual({ id: request.id });
    const [row] = await database
      .select()
      .from(operationalExports)
      .where(eq(operationalExports.id, request.id));
    expect(row).toMatchObject({ status: 'expired', artifact: null });
  });

  it('separates current access from policy-retained occurrence-time Agency history', async () => {
    const range = {
      from: new Date('2026-07-01T00:00:00Z'),
      to: new Date('2026-07-31T23:59:59Z'),
    };
    const source = await loadPartnerOperationalPortfolio(database, {
      userId: id.beforeOwner,
      partnerOrganizationId: id.partnerBefore,
      requestId: 'portfolio-source-history',
      ...range,
    });
    const target = await loadPartnerOperationalPortfolio(database, {
      userId: id.afterOwner,
      partnerOrganizationId: id.partnerAfter,
      requestId: 'portfolio-target-current',
      ...range,
    });
    expect(source.distributors).toContainEqual(
      expect.objectContaining({
        distributorOrganizationId: id.distributor,
        currentAccess: false,
        historyAccess: true,
        historyPolicy: 'source_retained_attributed_history',
        transactionCount: '1',
      })
    );
    expect(target.distributors).toContainEqual(
      expect.objectContaining({
        distributorOrganizationId: id.distributor,
        currentAccess: true,
        historyPolicy: 'current_attributed_history',
        transactionCount: '2',
      })
    );
    expect(
      target.recentActivity.some(
        ({ providerEventId }) => providerEventId === id.eventOne
      )
    ).toBe(false);
  });
});
