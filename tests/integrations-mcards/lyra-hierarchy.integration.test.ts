import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  loadMappedDistributorSummary,
  searchMappedCardholders,
} from '../../modules/integrations-mcards';
import { RequestAccessDeniedError } from '../../modules/identity-access/domain/authorization';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  partner: 'a7100000-0000-4000-8000-000000000001',
  distributor: 'd7100000-0000-4000-8000-000000000001',
  owner: 'c7100000-0000-4000-8000-000000000001',
  agencyAnalyst: 'c7100000-0000-4000-8000-000000000002',
  outsider: 'c7100000-0000-4000-8000-000000000003',
  connection: 'e7100000-0000-4000-8000-000000000001',
  mapping: 'f7100000-0000-4000-8000-000000000001',
  distributorExternal: '17100000-0000-4000-8000-000000000001',
  programExternal: '17100000-0000-4000-8000-000000000002',
  cardholderExternal: '17100000-0000-4000-8000-000000000003',
  issuedCardExternal: '17100000-0000-4000-8000-000000000004',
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
      ('${id.owner}', 'lyra-owner@example.test', 'active'),
      ('${id.agencyAnalyst}', 'lyra-analyst@example.test', 'active'),
      ('${id.outsider}', 'lyra-outsider@example.test', 'active');
    insert into app.organizations (id, type, name, slug) values
      ('${id.partner}', 'partner', 'Lyra Agency', 'lyra-agency'),
      ('${id.distributor}', 'distributor', 'Lyra Distributor', 'lyra-distributor');
    insert into app.organization_relationships (
      id, type, parent_organization_id, child_organization_id, status, valid_from
    ) values (
      '27100000-0000-4000-8000-000000000001', 'governs',
      '${id.partner}', '${id.distributor}', 'active', '2026-01-01'
    );
    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values
      ('37100000-0000-4000-8000-000000000001', '${id.owner}',
       '${id.distributor}', 'active', '2026-01-01'),
      ('37100000-0000-4000-8000-000000000002', '${id.agencyAnalyst}',
       '${id.partner}', 'active', '2026-01-01');
    insert into app.membership_roles (membership_id, role_template_id)
    select '37100000-0000-4000-8000-000000000001', id
    from app.role_templates where key = 'distributor_owner';
    insert into app.membership_roles (membership_id, role_template_id)
    select '37100000-0000-4000-8000-000000000002', id
    from app.role_templates where key = 'partner_analyst';
    insert into app.membership_access_scopes (membership_id, scope_type) values
      ('37100000-0000-4000-8000-000000000001', 'organization_only'),
      ('37100000-0000-4000-8000-000000000002', 'all_governed');
    insert into internal.external_connections (
      id, environment, name, status, api_base_url, credential_reference,
      capabilities, health_status
    ) values (
      '${id.connection}', 'uat', 'Lyra UAT', 'active',
      'https://staging-us.mcards.com', 'env:MCARDS_LYRA_TEST_TOKEN',
      '["distributors.read"]'::jsonb, 'healthy'
    );
    insert into internal.mcards_mapping_sets (
      id, distributor_organization_id, connection_id, version, status,
      association_confirmed, confirmed_by_user_id, confirmed_at,
      activated_by_user_id, activated_at
    ) values (
      '${id.mapping}', '${id.distributor}', '${id.connection}', 1, 'draft',
      true, '${id.owner}', now(), null, null
    );
    insert into internal.external_mappings (
      mapping_set_id, resource_type, external_id, is_primary
    ) values
      ('${id.mapping}', 'distributor', '${id.distributorExternal}', false),
      ('${id.mapping}', 'distributor_card', '${id.programExternal}', true);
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
  delete process.env.MCARDS_LYRA_TEST_TOKEN;
  vi.unstubAllGlobals();
});

function providerFetch(programId = id.programExternal) {
  return vi.fn(async (request: RequestInfo | URL) => {
    const url = new URL(String(request));
    if (url.pathname.endsWith('/dashboard/stats')) {
      return Response.json({ total_cardholders: 1 });
    }
    if (url.pathname.endsWith('/distributor_cards')) {
      return Response.json({
        distributor_cards: [
          {
            distributor_card_uuid: programId,
            distributor_card_title: 'Lyra card',
            status: 'active',
          },
        ],
        pagination: { page: 1, per_page: 100, total_count: 1 },
      });
    }
    if (url.pathname.endsWith(`/distributors/${id.distributorExternal}`)) {
      return Response.json({
        distributor_uuid: id.distributorExternal,
        distributor_name: 'Provider Distributor',
        distributor_operations_account: {},
      });
    }
    if (url.pathname.endsWith('/cardholders')) {
      return Response.json({
        cardholders: [
          {
            cardholder_uuid: id.cardholderExternal,
            first_name: 'Grace',
            last_name: 'Hopper',
            email: 'grace@example.test',
            phone: '+15555550199',
            status: 'active',
            cardholder_cards: [
              {
                cardholder_card_uuid: id.issuedCardExternal,
                last_four: '0199',
                status: 'active',
                distributor_card: {
                  distributor_card_uuid: programId,
                  distributor_card_title: 'Lyra card',
                },
              },
            ],
          },
        ],
        pagination: { page: 1, per_page: 40, total_count: 1 },
      });
    }
    return Response.json({ error: 'unexpected fixture path' }, { status: 404 });
  });
}

describe('L02 isolated actor journeys', () => {
  it('loads a source-labelled mapped Distributor hierarchy', async () => {
    process.env.MCARDS_LYRA_TEST_TOKEN = 'Bearer test-only';
    const fetchMock = providerFetch();
    vi.stubGlobal('fetch', fetchMock);
    const result = await loadMappedDistributorSummary(database, {
      userId: id.owner,
      distributorOrganizationId: id.distributor,
      requestId: 'lyra-summary',
    });
    expect(result).toMatchObject({
      source: 'mCards',
      scope: 'mapped_distributor',
      distributor: { id: id.distributorExternal },
      programs: [{ id: id.programExternal }],
      facts: { total_cardholders: 1 },
      freshness: { state: 'fresh' },
    });
    expect(JSON.stringify(result)).not.toContain('Bearer test-only');
  });

  it('applies local path-aware PII masking and denies an outsider before HTTP', async () => {
    process.env.MCARDS_LYRA_TEST_TOKEN = 'Bearer test-only';
    const fetchMock = providerFetch();
    vi.stubGlobal('fetch', fetchMock);
    const owner = await searchMappedCardholders(database, {
      userId: id.owner,
      distributorOrganizationId: id.distributor,
      requestId: 'lyra-owner-list',
      page: 1,
      perPage: 40,
    });
    expect(owner.items[0]).toMatchObject({
      email: 'grace@example.test',
      phone: '+15555550199',
    });
    const inherited = await searchMappedCardholders(database, {
      userId: id.agencyAnalyst,
      distributorOrganizationId: id.distributor,
      requestId: 'lyra-agency-list',
      page: 1,
      perPage: 40,
    });
    expect(inherited.items[0]).toMatchObject({
      email: 'g***@example.test',
      phone: '********0199',
    });
    const attemptsBeforeDeniedRead = fetchMock.mock.calls.length;
    await expect(
      searchMappedCardholders(database, {
        userId: id.outsider,
        distributorOrganizationId: id.distributor,
        requestId: 'lyra-outsider-list',
        page: 1,
        perPage: 40,
      })
    ).rejects.toBeInstanceOf(RequestAccessDeniedError);
    expect(fetchMock).toHaveBeenCalledTimes(attemptsBeforeDeniedRead);
  });

  it('fails closed when a provider child belongs to a different program', async () => {
    process.env.MCARDS_LYRA_TEST_TOKEN = 'Bearer test-only';
    vi.stubGlobal(
      'fetch',
      providerFetch('99999999-9999-4999-8999-999999999999')
    );
    await expect(
      searchMappedCardholders(database, {
        userId: id.owner,
        distributorOrganizationId: id.distributor,
        requestId: 'lyra-substitution',
        page: 1,
        perPage: 40,
      })
    ).rejects.toThrow('provider_child_mapping_mismatch');
  });
});
