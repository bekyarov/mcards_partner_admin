import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  createAgencyMarketerMapping,
  loadAgencyDistributionDiagnostics,
} from '../../modules/integrations-mcards';
import { RequestAccessDeniedError } from '../../modules/identity-access';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  partner: 'a7500000-0000-4000-8000-000000000001',
  distributor: 'd7500000-0000-4000-8000-000000000001',
  partnerOwner: 'c7500000-0000-4000-8000-000000000001',
  platformAdmin: 'c7500000-0000-4000-8000-000000000002',
  outsider: 'c7500000-0000-4000-8000-000000000003',
  connection: 'e7500000-0000-4000-8000-000000000001',
  mappingSet: 'f7500000-0000-4000-8000-000000000001',
  marketer: '17500000-0000-4000-8000-000000000001',
  distributorExternal: '17500000-0000-4000-8000-000000000002',
  program: '17500000-0000-4000-8000-000000000003',
  feature: '17500000-0000-4000-8000-000000000004',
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
      ('${id.partnerOwner}', 'distribution-owner@example.test', 'active'),
      ('${id.platformAdmin}', 'distribution-platform@example.test', 'active'),
      ('${id.outsider}', 'distribution-outsider@example.test', 'active');
    insert into app.organizations (id, type, name, slug)
    values
      ('${id.partner}', 'partner', 'Distribution Agency', 'distribution-agency'),
      ('${id.distributor}', 'distributor', 'Distribution Distributor', 'distribution-distributor');
    insert into app.organization_relationships (
      id, type, parent_organization_id, child_organization_id, status, valid_from
    ) values (
      '27500000-0000-4000-8000-000000000001', 'governs',
      '${id.partner}', '${id.distributor}', 'active', '2026-01-01'
    );
    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values (
      '37500000-0000-4000-8000-000000000001',
      '${id.partnerOwner}', '${id.partner}', 'active', '2026-01-01'
    );
    insert into app.membership_roles (membership_id, role_template_id)
    values (
      '37500000-0000-4000-8000-000000000001',
      '20000000-0000-4000-8000-000000000001'
    );
    insert into app.membership_access_scopes (membership_id, scope_type)
    values (
      '37500000-0000-4000-8000-000000000001', 'all_governed'
    );
    insert into app.platform_memberships (id, user_id, status, valid_from)
    values (
      '47500000-0000-4000-8000-000000000001',
      '${id.platformAdmin}', 'active', '2026-01-01'
    );
    insert into app.platform_membership_roles (
      platform_membership_id, role_template_id
    ) values (
      '47500000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001'
    );
    insert into internal.external_connections (
      id, environment, name, status, api_base_url, credential_reference,
      capabilities, health_status
    ) values (
      '${id.connection}', 'uat', 'Distribution UAT', 'active',
      'https://staging-us.mcards.com', 'env:MCARDS_DISTRIBUTION_TEST_TOKEN',
      '["admin.read","marketer.read","webhooks.read"]'::jsonb, 'healthy'
    );
    insert into internal.mcards_mapping_sets (
      id, distributor_organization_id, connection_id, version, status,
      association_confirmed, confirmed_by_user_id, confirmed_at,
      activated_by_user_id, activated_at
    ) values (
      '${id.mappingSet}', '${id.distributor}', '${id.connection}', 1, 'draft',
      true, '${id.platformAdmin}', now(), null, null
    );
    insert into internal.external_mappings (
      mapping_set_id, resource_type, external_id, is_primary
    ) values
      ('${id.mappingSet}', 'distributor', '${id.distributorExternal}', false),
      ('${id.mappingSet}', 'distributor_card', '${id.program}', true);
    update internal.mcards_mapping_sets
    set status = 'active', activated_by_user_id = '${id.platformAdmin}',
        activated_at = now()
    where id = '${id.mappingSet}';
  `);
});

afterAll(async () => {
  await client.close();
});

afterEach(() => {
  delete process.env.MCARDS_DISTRIBUTION_TEST_TOKEN;
  vi.unstubAllGlobals();
});

function providerFetch() {
  return vi.fn(async (request: RequestInfo | URL) => {
    const path = new URL(String(request)).pathname;
    const pagination = {
      count: 1,
      page: 1,
      per_page: 40,
      total_count: 1,
    };
    if (path.endsWith('/marketers')) {
      return Response.json({
        marketers: [
          {
            marketer_uuid: id.marketer,
            name: 'Mapped Marketer',
            status: 'active',
          },
        ],
        pagination,
      });
    }
    if (path.endsWith('/distributors')) {
      return Response.json({
        distributors: [
          {
            distributor_uuid: id.distributorExternal,
            name: 'Mapped Distributor',
            marketer_uuid: id.marketer,
            status: 'active',
          },
        ],
        pagination,
      });
    }
    if (path.endsWith('/distributor_cards')) {
      return Response.json({
        distributor_cards: [
          {
            distributor_card_uuid: id.program,
            distributor_uuid: id.distributorExternal,
            name: 'Mapped Program',
            status: 'active',
          },
        ],
        pagination,
      });
    }
    if (path.endsWith('/features')) {
      return Response.json({
        features: [
          {
            feature_uuid: id.feature,
            display_title: 'Mapped Feature',
            status: 'active',
          },
        ],
        pagination,
      });
    }
    return Response.json({ error: 'unexpected path' }, { status: 404 });
  });
}

describe('L05 locally governed distribution diagnostics', () => {
  it('requires an independently reviewed Agency Marketer mapping', async () => {
    await expect(
      loadAgencyDistributionDiagnostics(database, {
        userId: id.partnerOwner,
        partnerOrganizationId: id.partner,
        requestId: 'distribution-no-mapping',
      })
    ).rejects.toThrow('agency_marketer_mapping_required');

    const mapping = await createAgencyMarketerMapping(database, {
      userId: id.platformAdmin,
      partnerOrganizationId: id.partner,
      connectionId: id.connection,
      marketerExternalId: id.marketer,
      associationConfirmed: true,
      reviewNote: 'Verified in the provider control plane.',
      requestId: 'distribution-create-mapping',
    });
    expect(mapping).toMatchObject({ version: 1, status: 'active' });
  });

  it('returns only mapped governed Distributor and program references', async () => {
    process.env.MCARDS_DISTRIBUTION_TEST_TOKEN = 'Bearer test-only';
    const fetchMock = providerFetch();
    vi.stubGlobal('fetch', fetchMock);
    const result = await loadAgencyDistributionDiagnostics(database, {
      userId: id.partnerOwner,
      partnerOrganizationId: id.partner,
      requestId: 'distribution-diagnostics',
    });
    expect(result).toMatchObject({
      source: 'mCards',
      scope: 'approved_agency_marketer_mapping',
      marketer: { id: id.marketer },
      distributors: [{ distributor_uuid: id.distributorExternal }],
      programs: [{ distributor_card_uuid: id.program }],
      coverage: { complete: false },
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('denies an unrelated local user before making provider requests', async () => {
    const fetchMock = providerFetch();
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      loadAgencyDistributionDiagnostics(database, {
        userId: id.outsider,
        partnerOrganizationId: id.partner,
        requestId: 'distribution-outsider',
      })
    ).rejects.toBeInstanceOf(RequestAccessDeniedError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
