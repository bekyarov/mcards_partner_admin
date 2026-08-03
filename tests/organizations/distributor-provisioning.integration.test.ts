import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  createGovernedDistributor,
  createPartnerOrganization,
  loadPartnerOrganizationManagement,
  updateGovernedDistributorStatus,
} from '../../modules/organizations';
import type { SiteDocument } from '../../modules/sites';
import {
  loadAgencyFeaturePolicies,
  loadDistributorAppMarketplace,
  setAgencyFeatureAllowSet,
} from '../../modules/program-config';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  partner: 'a9800000-0000-4000-8000-000000000001',
  partnerOwner: 'c9800000-0000-4000-8000-000000000001',
  membership: 'b9800000-0000-4000-8000-000000000001',
  platformAdmin: 'c9800000-0000-4000-8000-000000000002',
  platformMembership: 'f9800000-0000-4000-8000-000000000001',
};

let client: Awaited<
  ReturnType<typeof createMigratedTestDatabase>
>['client'];
let database: Database;

beforeAll(async () => {
  process.env.INVITATION_TOKEN_HMAC_KEY = '98'.repeat(32);
  const testDatabase = await createMigratedTestDatabase();
  client = testDatabase.client;
  database = testDatabase.database as unknown as Database;
  await syncSystemAuthorizationCatalog(database);
  await client.exec(`
    insert into identity.users (id, email, identity_status)
    values
      (
        '${id.partnerOwner}', 'provisioning-partner@example.test', 'active'
      ),
      (
        '${id.platformAdmin}', 'provisioning-platform@example.test', 'active'
      );
    insert into app.organizations (id, type, name, slug)
    values (
      '${id.partner}', 'partner', 'Provisioning Partner', 'provisioning-partner'
    );
    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values (
      '${id.membership}', '${id.partnerOwner}', '${id.partner}',
      'active', '2026-01-01'
    );
    insert into app.membership_roles (membership_id, role_template_id)
    values (
      '${id.membership}', '20000000-0000-4000-8000-000000000001'
    );
    insert into app.membership_access_scopes (membership_id, scope_type)
    values ('${id.membership}', 'all_governed');
    insert into app.platform_memberships (id, user_id, status, valid_from)
    values (
      '${id.platformMembership}', '${id.platformAdmin}',
      'active', '2026-01-01'
    );
    insert into app.platform_membership_roles (
      platform_membership_id, role_template_id
    ) values (
      '${id.platformMembership}',
      '10000000-0000-4000-8000-000000000001'
    );
  `);
});

afterAll(async () => {
  await client?.close();
});

describe('Distributor provisioning', () => {
  it('atomically provisions and revises the Agency feature ceiling and app composition', async () => {
    const result = await createGovernedDistributor(database, {
      userId: id.partnerOwner,
      partnerOrganizationId: id.partner,
      name: 'Feature Network',
      ownerEmail: 'owner@features.example.test',
      verticalKey: 'membership',
      timeZone: 'Europe/Bucharest',
      defaultCurrency: 'USD',
      allowedAppFeatureKeys: ['app.home', 'app.rewards', 'app.partners'],
      initialPreinstalledAppFeatureKeys: ['app.home', 'app.rewards'],
      operationalModuleKeys: ['module.reports'],
      idempotencyKey: 'e9800000-0000-4000-8000-000000000006',
      requestId: 'provision-feature-network',
    });
    expect(result).toMatchObject({
      allowedAppCount: 3,
      preinstalledAppCount: 2,
      featurePolicyStatus: 'provider_mapping_required',
    });

    const initialPolicy = await loadAgencyFeaturePolicies(database, {
      userId: id.partnerOwner,
      partnerOrganizationId: id.partner,
      distributorOrganizationId: result.distributorOrganizationId,
      requestId: 'load-initial-feature-policy',
    });
    expect(
      initialPolicy.items.find(({ key }) => key === 'app.rewards')
    ).toMatchObject({
      allowed: true,
      revision: 1,
      providerReconciliationStatus: 'mapping_required',
      providerExpectedOperation: 'marketer_assignment_reconcile',
    });
    expect(
      initialPolicy.items.find(({ key }) => key === 'module.reports')
    ).toMatchObject({ allowed: true, revision: 1 });
    const initialMarketplace = await loadDistributorAppMarketplace(database, {
      userId: id.partnerOwner,
      distributorOrganizationId: result.distributorOrganizationId,
      requestId: 'load-initial-marketplace',
    });
    expect(
      initialMarketplace.apps.find(({ key }) => key === 'app.rewards')
    ).toMatchObject({ agencyAllowed: true, state: 'preinstalled', order: 1 });
    expect(
      initialMarketplace.apps.find(({ key }) => key === 'app.partners')
    ).toMatchObject({ agencyAllowed: true, state: 'available', order: 2 });

    const policyUpdate = {
      userId: id.partnerOwner,
      partnerOrganizationId: id.partner,
      distributorOrganizationId: result.distributorOrganizationId,
      allowedFeatureKeys: ['app.home', 'app.partners', 'module.reports'],
      surfaces: ['operational_module', 'cardholder_app'],
      transferBehavior: 'revoke',
      reason: 'Remove Rewards from this Distributor ceiling',
      confirmedRevokedFeatureKeys: ['app.rewards'],
      expectedRevisions: Object.fromEntries(
        initialPolicy.items.map(({ key, revision }) => [key, revision])
      ),
    } as const;
    await expect(
      setAgencyFeatureAllowSet(database, {
        ...policyUpdate,
        confirmedRevokedFeatureKeys: [],
        idempotencyKey: 'e9800000-0000-4000-8000-000000000006',
        requestId: 'revoke-feature-rewards-without-confirmation',
      })
    ).rejects.toThrow('Revocation impact confirmation');

    const update = await setAgencyFeatureAllowSet(database, {
      ...policyUpdate,
      idempotencyKey: 'e9800000-0000-4000-8000-000000000007',
      requestId: 'revoke-feature-rewards',
    });
    expect(update.changedFeatureKeys).toContain('app.rewards');

    const revisedMarketplace = await loadDistributorAppMarketplace(database, {
      userId: id.partnerOwner,
      distributorOrganizationId: result.distributorOrganizationId,
      requestId: 'load-revised-marketplace',
    });
    expect(
      revisedMarketplace.apps.find(({ key }) => key === 'app.rewards')
    ).toMatchObject({ agencyAllowed: false, state: 'locked' });
    const revisedPolicy = await loadAgencyFeaturePolicies(database, {
      userId: id.partnerOwner,
      partnerOrganizationId: id.partner,
      distributorOrganizationId: result.distributorOrganizationId,
      requestId: 'load-revised-feature-policy',
    });
    expect(
      revisedPolicy.items.find(({ key }) => key === 'app.rewards')
    ).toMatchObject({
      allowed: false,
      providerReconciliationStatus: 'cleanup_pending',
      providerExpectedOperation: 'distributor_card_cleanup',
    });
    expect(
      revisedPolicy.history.filter(({ featureKey }) => featureKey === 'app.rewards')
    ).toHaveLength(2);
    const versions = await client.query<{ count: string }>(`
      select count(*)::text as count
      from app.agency_feature_policy_versions
      where distributor_organization_id = '${result.distributorOrganizationId}'
        and feature_key = 'app.rewards'
    `);
    expect(versions.rows[0]?.count).toBe('2');
  });

  it('atomically creates a site from the assigned vertical preset', async () => {
    const result = await createGovernedDistributor(database, {
      userId: id.partnerOwner,
      partnerOrganizationId: id.partner,
      name: 'Hope Church',
      ownerEmail: 'pastor@hope.example.test',
      verticalKey: 'church',
      timeZone: 'Europe/Sofia',
      defaultCurrency: 'USD',
      idempotencyKey: 'e9800000-0000-4000-8000-000000000001',
      requestId: 'provision-hope-church',
    });

    const persisted = await client.query<{
      site_id: string;
      preset_key: string;
      publication_status: string;
      normalized_path: string;
      document: SiteDocument;
      published_document: {
        pagesByPath: Record<
          string,
          { seo: { title?: string }; sections: Array<{ content: unknown }> }
        >;
      };
    }>(`
      select
        site.id as site_id,
        site.preset_key,
        site.publication_status,
        route.normalized_path,
        draft.document,
        version.bundle as published_document
      from app.sites as site
      inner join app.site_drafts as draft on draft.site_id = site.id
      inner join app.site_versions as version
        on version.id = site.published_version_id
      inner join app.route_claims as route
        on route.site_id = site.id
       and route.is_primary = true
       and route.released_at is null
      where site.owner_organization_id = '${result.distributorOrganizationId}'
    `);
    expect('siteId' in result).toBe(true);
    expect('siteId' in result ? result.siteId : null).toBe(
      persisted.rows[0]?.site_id
    );
    expect(persisted.rows[0]?.preset_key).toBe('distributor_church');
    expect(persisted.rows[0]).toMatchObject({
      publication_status: 'published',
      normalized_path: '/networks/hope-church',
      published_document: {
        pagesByPath: {
          '/': {
            seo: { title: 'Hope Church — Coming soon' },
          },
        },
      },
    });
    const homeHero = persisted.rows[0]?.document.pages
      .find(({ pageType }) => pageType === 'home')
      ?.sections.find(({ type }) => type === 'hero');
    expect(homeHero?.content.heading).toBe(
      'One card. One community. One mission.'
    );
  });

  it('atomically creates an Agency site with its slug and coming-soon publication', async () => {
    const result = await createPartnerOrganization(database, {
      userId: id.platformAdmin,
      name: 'Future Agency',
      slug: 'future-agency',
      ownerEmail: 'owner@future-agency.example.test',
      timeZone: 'Europe/Sofia',
      defaultCurrency: 'USD',
      idempotencyKey: 'e9800000-0000-4000-8000-000000000005',
      requestId: 'provision-future-agency',
    });

    const persisted = await client.query<{
      site_id: string;
      publication_status: string;
      normalized_path: string;
      title: string;
    }>(`
      select
        site.id as site_id,
        site.publication_status,
        route.normalized_path,
        version.bundle->'pagesByPath'->'/'->'seo'->>'title' as title
      from app.sites as site
      inner join app.site_versions as version
        on version.id = site.published_version_id
      inner join app.route_claims as route
        on route.site_id = site.id
       and route.is_primary = true
       and route.released_at is null
      where site.owner_organization_id = '${result.partnerOrganizationId}'
    `);
    expect('siteId' in result).toBe(true);
    const siteId = 'siteId' in result ? result.siteId : null;
    expect(siteId).toBe(persisted.rows[0]?.site_id);
    expect(persisted.rows[0]).toEqual({
      site_id: siteId,
      publication_status: 'published',
      normalized_path: '/networks/future-agency',
      title: 'Future Agency — Coming soon',
    });
  });

  it('derives the Agency pipeline stage and preserves launch state across suspension', async () => {
    const result = await createGovernedDistributor(database, {
      userId: id.partnerOwner,
      partnerOrganizationId: id.partner,
      name: 'Lifecycle Club',
      ownerEmail: 'owner@lifecycle.example.test',
      verticalKey: 'membership',
      timeZone: 'Europe/Sofia',
      defaultCurrency: 'USD',
      idempotencyKey: 'e9800000-0000-4000-8000-000000000002',
      requestId: 'provision-lifecycle-club',
    });

    const initial = await loadPartnerOrganizationManagement(database, {
      userId: id.partnerOwner,
      partnerOrganizationId: id.partner,
      requestId: 'load-lifecycle-club',
    });
    expect(
      initial.distributors.find(
        ({ id }) => id === result.distributorOrganizationId
      )
    ).toMatchObject({
      status: 'active',
      pipelineStage: 'invited',
      launchState: 'mapping_required',
      readinessStatus: 'unknown',
      ownerInvitationStatus: 'pending',
    });

    await updateGovernedDistributorStatus(database, {
      userId: id.partnerOwner,
      partnerOrganizationId: id.partner,
      distributorOrganizationId: result.distributorOrganizationId,
      status: 'suspended',
      idempotencyKey: 'e9800000-0000-4000-8000-000000000003',
      requestId: 'suspend-lifecycle-club',
    });

    const suspended = await client.query<{
      organization_status: string;
      launch_state: string;
      suspended_from_state: string | null;
      suspension_source: string | null;
    }>(`
      select
        organization.status as organization_status,
        launch.state as launch_state,
        launch.suspended_from_state,
        launch.suspension_source
      from app.organizations as organization
      inner join app.distributor_launches as launch
        on launch.distributor_organization_id = organization.id
      where organization.id = '${result.distributorOrganizationId}'
    `);
    expect(suspended.rows[0]).toEqual({
      organization_status: 'suspended',
      launch_state: 'suspended',
      suspended_from_state: 'mapping_required',
      suspension_source: 'agency',
    });

    await updateGovernedDistributorStatus(database, {
      userId: id.partnerOwner,
      partnerOrganizationId: id.partner,
      distributorOrganizationId: result.distributorOrganizationId,
      status: 'active',
      idempotencyKey: 'e9800000-0000-4000-8000-000000000004',
      requestId: 'reactivate-lifecycle-club',
    });

    const reactivated = await client.query<{
      organization_status: string;
      launch_state: string;
      suspended_from_state: string | null;
      suspension_source: string | null;
    }>(`
      select
        organization.status as organization_status,
        launch.state as launch_state,
        launch.suspended_from_state,
        launch.suspension_source
      from app.organizations as organization
      inner join app.distributor_launches as launch
        on launch.distributor_organization_id = organization.id
      where organization.id = '${result.distributorOrganizationId}'
    `);
    expect(reactivated.rows[0]).toEqual({
      organization_status: 'active',
      launch_state: 'mapping_required',
      suspended_from_state: null,
      suspension_source: null,
    });
  });
});
