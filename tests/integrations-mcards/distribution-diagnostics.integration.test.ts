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
  executeApprovedMarketerAssignmentIntent,
  loadAgencyDistributionDiagnostics,
  listPartnerMarketerAssignmentIntents,
  requestMarketerAssignmentIntent,
  reviewGatedProviderIntent,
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
  syndication: '17500000-0000-4000-8000-000000000005',
  assignment: '17500000-0000-4000-8000-000000000006',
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
      '["admin.read","marketer.read","marketer.features.write","webhooks.read"]'::jsonb, 'healthy'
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
    insert into internal.provider_feature_catalog_links (
      connection_id, feature_key, provider_feature_external_id, status,
      created_by_user_id, updated_by_user_id
    ) values (
      '${id.connection}', 'app.rewards', '${id.feature}', 'active',
      '${id.platformAdmin}', '${id.platformAdmin}'
    );
    insert into app.agency_feature_provider_projections (
      partner_organization_id, distributor_organization_id, feature_key,
      desired_allowed, desired_revision, desired_content_hash, source,
      effective_grant_ids, transfer_behavior, expected_operation,
      reconciliation_status, updated_by_user_id
    ) values (
      '${id.partner}', '${id.distributor}', 'app.rewards', true, 1,
      repeat('a', 64), 'agency_management', '[]'::jsonb, 'revoke',
      'marketer_assignment_reconcile', 'mapping_required', '${id.partnerOwner}'
    );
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
  let assignmentMode = 'unconfirmed_selected_cards';
  let assignmentPresent = true;
  return vi.fn(async (request: RequestInfo | URL, init?: RequestInit) => {
    const providerRequest =
      request instanceof Request && !init
        ? request
        : new Request(request, init);
    const path = new URL(providerRequest.url).pathname;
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
    if (path.endsWith(`/features/${id.feature}`)) {
      return Response.json({
        feature_uuid: id.feature,
        display_title: 'Mapped Feature',
        status: 'active',
      });
    }
    if (path.endsWith(`/features/${id.feature}/syndications`)) {
      return Response.json({
        syndications: [
          {
            syndication_uuid: id.syndication,
            feature_uuid: id.feature,
            business_uuid: id.marketer,
            business_name: 'Mapped Marketer',
            assignment_mode: 'unconfirmed_selected_distributors',
            status: 'active',
          },
        ],
        pagination,
      });
    }
    if (path.endsWith(`/assignments/${id.assignment}/cards`)) {
      return Response.json({
        cards: [
          {
            distributor_card_uuid: id.program,
            distributor_card_name: 'Mapped Program',
            status: 'active',
          },
        ],
      });
    }
    if (path.endsWith(`/assignments/${id.assignment}/summary`)) {
      return Response.json({
        assignment_uuid: id.assignment,
        distributor_uuid: id.distributorExternal,
        distributor_name: 'Mapped Distributor',
        card_assignment_mode: assignmentMode,
        total_cards: 1,
        bundled_cards: 1,
      });
    }
    if (
      path.endsWith(`/assignments/${id.assignment}`) &&
      providerRequest.method === 'PATCH'
    ) {
      const body = (await providerRequest.json()) as {
        card_assignment_mode: string;
      };
      assignmentMode = body.card_assignment_mode;
      return Response.json({
        assignment: {
          assignment_uuid: id.assignment,
          syndication_uuid: id.syndication,
          distributor_uuid: id.distributorExternal,
          distributor_name: 'Mapped Distributor',
          card_assignment_mode: assignmentMode,
          status: 'active',
        },
      });
    }
    if (
      path.endsWith(`/assignments/${id.assignment}`) &&
      providerRequest.method === 'DELETE'
    ) {
      assignmentPresent = false;
      return new Response(null, { status: 204 });
    }
    if (path.endsWith('/assignments')) {
      return Response.json({
        assignments: assignmentPresent ? [
          {
            assignment_uuid: id.assignment,
            syndication_uuid: id.syndication,
            distributor_uuid: id.distributorExternal,
            distributor_name: 'Mapped Distributor',
            card_assignment_mode: assignmentMode,
            status: 'active',
          },
        ] : [],
        pagination: assignmentPresent
          ? pagination
          : { ...pagination, count: 0, total_count: 0 },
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
      coverage: { complete: true },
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

  it('records a fully validated assignment request for Platform-approved dispatch', async () => {
    process.env.MCARDS_DISTRIBUTION_TEST_TOKEN = 'Bearer test-only';
    const fetchMock = providerFetch();
    vi.stubGlobal('fetch', fetchMock);
    const intent = await requestMarketerAssignmentIntent(database, {
      userId: id.partnerOwner,
      partnerOrganizationId: id.partner,
      distributorOrganizationId: id.distributor,
      connectionId: id.connection,
      document: {
        featureId: id.feature,
        syndicationId: id.syndication,
        marketerId: id.marketer,
        operation: {
          action: 'update',
          assignmentId: id.assignment,
          cardAssignmentMode: 'all_cards',
        },
        selectedCardIds: [id.program],
      },
      requestNote:
        'Request reviewed against the mapped Marketer, Distributor, and card.',
      requestId: 'mensa-marketer-intent',
    });
    expect(intent).toMatchObject({
      intentKind: 'marketer_assignment',
      status: 'requested',
      gateCode: 'D04_D05_D11',
      providerDispatchAvailable: false,
    });
    expect(
      fetchMock.mock.calls.every(
        ([request]) =>
          (request instanceof Request ? request.method : 'GET') === 'GET'
      )
    ).toBe(true);

    const listed = await listPartnerMarketerAssignmentIntents(database, {
      userId: id.partnerOwner,
      partnerOrganizationId: id.partner,
      requestId: 'mensa-marketer-intent-list',
    });
    expect(listed).toMatchObject({
      executionPolicy: {
        agencyRole: 'request_or_moderate',
        providerExecutor: 'platform_only',
        providerDispatchAvailable: true,
      },
      intents: [{ intentId: intent.intentId }],
    });
    const reviewed = await reviewGatedProviderIntent(database, {
      userId: id.platformAdmin,
      intentId: intent.intentId,
      decision: 'approved',
      reviewNote:
        'Approved as local desired state while provider execution remains gated.',
      requestId: 'mensa-marketer-intent-review',
    });
    expect(reviewed).toMatchObject({
      status: 'approved',
      gateCode: 'D04_D05_D11',
      providerDispatchAvailable: true,
    });
    const executed = await executeApprovedMarketerAssignmentIntent(
      database,
      {
        userId: id.platformAdmin,
        intentId: intent.intentId,
        idempotencyKey: '87500000-0000-4000-8000-000000000001',
        requestId: 'mensa-marketer-intent-execute',
      },
      { flagEnabled: () => true }
    );
    expect(executed).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'matched',
    });
    const projections = await client.query<{
      provider_assignment_id: string | null;
      reconciliation_status: string;
      expected_operation: string;
    }>(`
      select provider_assignment_id, reconciliation_status, expected_operation
      from app.agency_feature_provider_projections
      where distributor_organization_id = '${id.distributor}'
        and feature_key = 'app.rewards'
    `);
    expect(projections.rows[0]).toEqual({
      provider_assignment_id: id.assignment,
      reconciliation_status: 'card_reconciliation_required',
      expected_operation: 'distributor_card_reconcile',
    });
    expect(
      fetchMock.mock.calls.some(
        ([request, init]) =>
          (request instanceof Request ? request.method : init?.method) ===
          'PATCH'
      )
    ).toBe(true);
  });

  it('executes assignment removal only after the card-cleanup projection is safe', async () => {
    process.env.MCARDS_DISTRIBUTION_TEST_TOKEN = 'Bearer test-only';
    const fetchMock = providerFetch();
    vi.stubGlobal('fetch', fetchMock);
    await client.exec(`
      update app.agency_feature_provider_projections
      set desired_allowed = false,
          desired_revision = desired_revision + 1,
          desired_content_hash = '${'c'.repeat(64)}',
          expected_operation = 'marketer_assignment_reconcile',
          reconciliation_status = 'assignment_required',
          provider_assignment_id = '${id.assignment}',
          updated_by_user_id = '${id.partnerOwner}',
          updated_at = now()
      where distributor_organization_id = '${id.distributor}'
        and feature_key = 'app.rewards'
    `);
    const intent = await requestMarketerAssignmentIntent(database, {
      userId: id.partnerOwner,
      partnerOrganizationId: id.partner,
      distributorOrganizationId: id.distributor,
      connectionId: id.connection,
      document: {
        featureId: id.feature,
        syndicationId: id.syndication,
        marketerId: id.marketer,
        operation: { action: 'remove', assignmentId: id.assignment },
        selectedCardIds: [],
      },
      requestNote:
        'Remove the assignment after complete card cleanup was verified.',
      requestId: 'mensa-marketer-remove-intent',
    });
    await reviewGatedProviderIntent(database, {
      userId: id.platformAdmin,
      intentId: intent.intentId,
      decision: 'approved',
      reviewNote: 'Approved removal after checking the local deny projection.',
      requestId: 'mensa-marketer-remove-review',
    });
    const executed = await executeApprovedMarketerAssignmentIntent(
      database,
      {
        userId: id.platformAdmin,
        intentId: intent.intentId,
        idempotencyKey: '87500000-0000-4000-8000-000000000002',
        requestId: 'mensa-marketer-remove-execute',
      },
      { flagEnabled: () => true }
    );
    expect(executed).toMatchObject({
      status: 'succeeded',
      reconciliationStatus: 'matched',
    });
    const projections = await client.query<{
      provider_assignment_id: string | null;
      reconciliation_status: string;
      expected_operation: string;
      last_evidence: Record<string, unknown>;
    }>(`
      select provider_assignment_id, reconciliation_status,
             expected_operation, last_evidence
      from app.agency_feature_provider_projections
      where distributor_organization_id = '${id.distributor}'
        and feature_key = 'app.rewards'
    `);
    expect(projections.rows[0]).toMatchObject({
      provider_assignment_id: null,
      reconciliation_status: 'reconciled',
      expected_operation: 'read_only_observation',
      last_evidence: {
        cardCleanupVerifiedBeforeAssignmentRemoval: true,
        adminSyndicationTreatment: 'retained_shared_by_default',
      },
    });
  });
});
