import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  loadMappedIssuedCardFinancials,
  loadMappedLinkedBankTransactions,
  providerResourceLinks,
} from '../../modules/integrations-mcards';
import { RequestAccessDeniedError } from '../../modules/identity-access/domain/authorization';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  distributor: 'd7300000-0000-4000-8000-000000000001',
  owner: 'c7300000-0000-4000-8000-000000000001',
  admin: 'c7300000-0000-4000-8000-000000000002',
  connection: 'e7300000-0000-4000-8000-000000000001',
  mapping: 'f7300000-0000-4000-8000-000000000001',
  distributorExternal: '17300000-0000-4000-8000-000000000001',
  program: '17300000-0000-4000-8000-000000000002',
  issuedCard: '17300000-0000-4000-8000-000000000003',
  account: '17300000-0000-4000-8000-000000000004',
  transaction: '17300000-0000-4000-8000-000000000005',
};

let client: Awaited<ReturnType<typeof createMigratedTestDatabase>>['client'];
let database: Database;

beforeAll(async () => {
  const testDatabase = await createMigratedTestDatabase();
  client = testDatabase.client;
  database = testDatabase.database as unknown as Database;
  await syncSystemAuthorizationCatalog(database);
  await client.exec(`
    insert into identity.users (id, email, identity_status) values
      ('${id.owner}', 'cards-owner@example.test', 'active'),
      ('${id.admin}', 'cards-admin@example.test', 'active');
    insert into app.organizations (id, type, name, slug)
    values ('${id.distributor}', 'distributor', 'Cards Distributor', 'cards-distributor');
    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values
      ('37300000-0000-4000-8000-000000000001', '${id.owner}',
       '${id.distributor}', 'active', '2026-01-01'),
      ('37300000-0000-4000-8000-000000000002', '${id.admin}',
       '${id.distributor}', 'active', '2026-01-01');
    insert into app.membership_roles (membership_id, role_template_id)
    select '37300000-0000-4000-8000-000000000001', id
    from app.role_templates where key = 'distributor_owner';
    insert into app.membership_roles (membership_id, role_template_id)
    select '37300000-0000-4000-8000-000000000002', id
    from app.role_templates where key = 'distributor_admin';
    insert into app.membership_access_scopes (membership_id, scope_type) values
      ('37300000-0000-4000-8000-000000000001', 'organization_only'),
      ('37300000-0000-4000-8000-000000000002', 'organization_only');
    insert into internal.external_connections (
      id, environment, name, status, api_base_url, credential_reference,
      capabilities, health_status
    ) values (
      '${id.connection}', 'uat', 'Cards UAT', 'active',
      'https://staging-us.mcards.com', 'env:MCARDS_CARDS_TEST_TOKEN',
      '["cards.read","payment.read"]'::jsonb, 'healthy'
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
  delete process.env.MCARDS_CARDS_TEST_TOKEN;
  vi.unstubAllGlobals();
});

function providerFetch(program = id.program) {
  return vi.fn(async (request: RequestInfo | URL) => {
    const path = new URL(String(request)).pathname;
    if (path.endsWith(`/cardholder_cards/${id.issuedCard}`)) {
      return Response.json({
        cardholder_card: {
          cardholder_card_uuid: id.issuedCard,
          distributor_card_uuid: program,
          title: 'Issued card',
          locked: false,
        },
      });
    }
    if (path.endsWith('/payment_accounts')) {
      return Response.json({
        payment_accounts: [
          {
            payment_account_uuid: id.account,
            payment_account_type: 'payment_gateway',
          },
        ],
        pagination: { count: 1, page: 1, per_page: 20, total_count: 1 },
      });
    }
    if (path.endsWith('/transactions')) {
      return Response.json({
        cardholder_card_transactions: [
          {
            cardholder_card_transaction_uuid: id.transaction,
            total_amount: 12.5,
            created_at: '2026-07-23T10:00:00Z',
            updated_at: '2026-07-23T10:00:01Z',
          },
        ],
        pagination: { count: 1, page: 1, per_page: 20, total_count: 1 },
      });
    }
    return Response.json({ error: 'unexpected path' }, { status: 404 });
  });
}

describe('L03 Cards and Payment tenant isolation', () => {
  it('validates ancestry and records namespaced provider identities', async () => {
    process.env.MCARDS_CARDS_TEST_TOKEN = 'Bearer test-only';
    vi.stubGlobal('fetch', providerFetch());
    const result = await loadMappedIssuedCardFinancials(database, {
      userId: id.owner,
      distributorOrganizationId: id.distributor,
      issuedCardId: id.issuedCard,
      requestId: 'cards-financials',
    });
    expect(result).toMatchObject({
      card: { id: id.issuedCard, programId: id.program },
      accounts: [{ id: id.account }],
      transactions: [{ id: id.transaction, amount: '12.5' }],
    });
    const links = await database
      .select({
        namespace: providerResourceLinks.namespace,
        externalId: providerResourceLinks.externalId,
      })
      .from(providerResourceLinks);
    expect(links).toEqual(
      expect.arrayContaining([
        { namespace: 'cards.cardholder_card', externalId: id.issuedCard },
        { namespace: 'cards.payment_account', externalId: id.account },
        { namespace: 'cards.card_transaction', externalId: id.transaction },
      ])
    );
  });

  it('rejects cross-program issued cards and broad-admin linked-bank access', async () => {
    process.env.MCARDS_CARDS_TEST_TOKEN = 'Bearer test-only';
    const fetchMock = providerFetch('99999999-9999-4999-8999-999999999999');
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      loadMappedIssuedCardFinancials(database, {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        issuedCardId: id.issuedCard,
        requestId: 'cards-cross-program',
      })
    ).rejects.toThrow('provider_child_mapping_mismatch');

    const before = fetchMock.mock.calls.length;
    await expect(
      loadMappedLinkedBankTransactions(database, {
        userId: id.admin,
        distributorOrganizationId: id.distributor,
        issuedCardId: id.issuedCard,
        paymentAccountId: id.account,
        requestId: 'linked-bank-admin',
      })
    ).rejects.toBeInstanceOf(RequestAccessDeniedError);
    expect(fetchMock).toHaveBeenCalledTimes(before);
  });
});
