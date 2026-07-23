import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import { searchMappedActivityTransactions } from '../../modules/integrations-mcards';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  distributor: 'd7400000-0000-4000-8000-000000000001',
  owner: 'c7400000-0000-4000-8000-000000000001',
  connection: 'e7400000-0000-4000-8000-000000000001',
  mapping: 'f7400000-0000-4000-8000-000000000001',
  distributorExternal: '17400000-0000-4000-8000-000000000001',
  program: '17400000-0000-4000-8000-000000000002',
  transaction: '17400000-0000-4000-8000-000000000003',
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
    values ('${id.owner}', 'activity-owner@example.test', 'active');
    insert into app.organizations (id, type, name, slug)
    values ('${id.distributor}', 'distributor', 'Activity Distributor', 'activity-distributor');
    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values (
      '37400000-0000-4000-8000-000000000001', '${id.owner}',
      '${id.distributor}', 'active', '2026-01-01'
    );
    insert into app.membership_roles (membership_id, role_template_id)
    select '37400000-0000-4000-8000-000000000001', id
    from app.role_templates where key = 'distributor_owner';
    insert into app.membership_access_scopes (membership_id, scope_type)
    values ('37400000-0000-4000-8000-000000000001', 'organization_only');
    insert into internal.external_connections (
      id, environment, name, status, api_base_url, credential_reference,
      capabilities, health_status
    ) values (
      '${id.connection}', 'uat', 'Activity UAT', 'active',
      'https://staging-us.mcards.com', 'env:MCARDS_ACTIVITY_TEST_TOKEN',
      '["distributors.read","currency.read","cards.read"]'::jsonb, 'healthy'
    );
    insert into internal.mcards_mapping_sets (
      id, distributor_organization_id, connection_id, version, status,
      association_confirmed, confirmed_by_user_id, confirmed_at
    ) values (
      '${id.mapping}', '${id.distributor}', '${id.connection}', 1, 'draft',
      true, '${id.owner}', now()
    );
    insert into internal.external_mappings (
      mapping_set_id, resource_type, external_id, is_primary
    ) values
      ('${id.mapping}', 'distributor', '${id.distributorExternal}', false),
      ('${id.mapping}', 'distributor_card', '${id.program}', true);
    update internal.mcards_mapping_sets
    set status = 'active', activated_by_user_id = '${id.owner}',
        activated_at = now()
    where id = '${id.mapping}';
  `);
});

afterAll(async () => {
  await client.close();
});

afterEach(() => {
  delete process.env.MCARDS_ACTIVITY_TEST_TOKEN;
  vi.unstubAllGlobals();
});

function providerFetch(programId = id.program) {
  return vi.fn(async (request: RequestInfo | URL) => {
    const url = new URL(String(request));
    if (url.pathname.endsWith('/transactions_summary')) {
      return Response.json({
        summary: {
          total_amount: 19.95,
          currency: 'USD',
          transaction_count: 1,
          distinct_cardholder_count: 1,
        },
        window: {
          from: url.searchParams.get('from'),
          to: url.searchParams.get('to'),
        },
      });
    }
    if (url.pathname.endsWith('/transactions')) {
      return Response.json({
        transactions: [
          {
            transaction_uuid: id.transaction,
            amount: 19.95,
            currency: 'USD',
            occurred_at: '2026-07-20T10:00:00Z',
            status: 'settled',
            cardholder_card: {
              distributor_card_uuid: programId,
            },
          },
        ],
        pagination: { page: 1, per_page: 40, total_count: 1 },
      });
    }
    if (url.pathname.endsWith(`/transactions/${id.transaction}`)) {
      return Response.json({
        transaction: {
          transaction_uuid: id.transaction,
          amount: 19.95,
          currency: 'USD',
          occurred_at: '2026-07-20T10:00:00Z',
          status: 'settled',
          cardholder_card: {
            distributor_card_uuid: programId,
          },
        },
      });
    }
    return Response.json({ error: 'unexpected path' }, { status: 404 });
  });
}

describe('L04 mapped transaction activity', () => {
  it('queries each mapped program with a bounded source-labelled window', async () => {
    process.env.MCARDS_ACTIVITY_TEST_TOKEN = 'Bearer test-only';
    const fetchMock = providerFetch();
    vi.stubGlobal('fetch', fetchMock);
    const result = await searchMappedActivityTransactions(database, {
      userId: id.owner,
      distributorOrganizationId: id.distributor,
      requestId: 'activity-list',
      from: '2026-07-01T00:00:00Z',
      to: '2026-07-23T00:00:00Z',
      transactionId: id.transaction,
    });
    expect(result).toMatchObject({
      source: 'mCards',
      scope: 'mapped_programs',
      coverage: { complete: false },
      programs: [
        {
          programId: id.program,
          items: [{ id: id.transaction, amount: '19.95' }],
          sourceFacts: {
            totalAmount: '19.95',
            currency: 'USD',
            transactionCount: 1,
          },
        },
      ],
      detail: { id: id.transaction },
    });
    expect(
      fetchMock.mock.calls.every(([request]) =>
        String(request).includes(encodeURIComponent(id.program)) ||
        String(request).endsWith(`/transactions/${id.transaction}`)
      )
    ).toBe(true);
  });

  it('fails closed when a transaction names another program', async () => {
    process.env.MCARDS_ACTIVITY_TEST_TOKEN = 'Bearer test-only';
    vi.stubGlobal(
      'fetch',
      providerFetch('99999999-9999-4999-8999-999999999999')
    );
    await expect(
      searchMappedActivityTransactions(database, {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        requestId: 'activity-cross-program',
      })
    ).rejects.toThrow('provider_child_mapping_mismatch');
  });
});
