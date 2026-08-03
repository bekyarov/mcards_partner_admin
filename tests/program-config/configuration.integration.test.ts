import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  decideConfigurationModeration,
  issueEntitlementGrant,
  loadConfigurationWorkspace,
  loadPublishedConfigurationProjection,
  publishConfigurationVersion,
  saveConfigurationDraft,
  setModerationPolicy,
  submitConfigurationForModeration,
} from '../../modules/program-config';
import { createPublicSiteBindingResolver } from '../../modules/sites';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  partner: 'a8100000-0000-4000-8000-000000000001',
  distributor: 'd8100000-0000-4000-8000-000000000001',
  partnerOwner: 'c8100000-0000-4000-8000-000000000001',
  distributorOwner: 'c8100000-0000-4000-8000-000000000002',
};

const firstBrand = {
  displayName: 'Future Card',
  colors: {
    primary: '#112233',
    accent: '#AABBCC',
    background: '#FFFFFF',
  },
  terminology: {
    memberSingular: 'member',
    memberPlural: 'members',
    rewardSingular: 'reward',
    rewardPlural: 'rewards',
  },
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
      ('${id.partnerOwner}', 'mensa-partner@example.test', 'active'),
      ('${id.distributorOwner}', 'mensa-distributor@example.test', 'active');

    insert into app.organizations (id, type, name, slug)
    values
      ('${id.partner}', 'partner', 'Mensa Agency', 'mensa-agency'),
      ('${id.distributor}', 'distributor', 'Mensa Distributor', 'mensa-distributor');

    insert into app.organization_relationships (
      id, type, parent_organization_id, child_organization_id, status, valid_from
    ) values (
      'e8100000-0000-4000-8000-000000000001', 'governs',
      '${id.partner}', '${id.distributor}', 'active', '2026-01-01'
    );

    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values
      (
        'b8100000-0000-4000-8000-000000000001',
        '${id.partnerOwner}', '${id.partner}', 'active', '2026-01-01'
      ),
      (
        'b8100000-0000-4000-8000-000000000002',
        '${id.distributorOwner}', '${id.distributor}', 'active', '2026-01-01'
      );
    insert into app.membership_roles (membership_id, role_template_id)
    values
      (
        'b8100000-0000-4000-8000-000000000001',
        '20000000-0000-4000-8000-000000000001'
      ),
      (
        'b8100000-0000-4000-8000-000000000002',
        '30000000-0000-4000-8000-000000000001'
      );
    insert into app.membership_access_scopes (membership_id, scope_type)
    values
      ('b8100000-0000-4000-8000-000000000001', 'all_governed'),
      ('b8100000-0000-4000-8000-000000000002', 'organization_only');

    insert into app.feature_catalog (key, name, category)
    values
      ('configuration.brand', 'Brand configuration', 'configuration'),
      ('configuration.card_product', 'Card product configuration', 'configuration'),
      ('configuration.app_composition', 'App composition', 'configuration'),
      ('configuration.benefit_program', 'Benefit program', 'configuration'),
      ('configuration.currency_display', 'Currency display', 'configuration'),
      ('configuration.operational_settings', 'Operational settings', 'configuration')
    on conflict (key) do nothing;
  `);
}, 30_000);

afterAll(async () => {
  await client.close();
});

describe('M01 configuration lifecycle', () => {
  it('enforces optimistic drafts, inherited moderation, immutable versions, entitlements, and rollback', async () => {
    await setModerationPolicy(database, {
      userId: id.partnerOwner,
      organizationId: id.partner,
      configurationKind: 'brand',
      mode: 'review_required',
      expectedRevision: 0,
      requestId: 'mensa-policy-review',
    });

    const draft = await saveConfigurationDraft(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      kind: 'brand',
      schemaVersion: 1,
      expectedRevision: 0,
      document: firstBrand,
      requestId: 'mensa-draft-one',
    });
    expect(draft.revision).toBe(1);
    const replayedDraft = await saveConfigurationDraft(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      kind: 'brand',
      schemaVersion: 1,
      expectedRevision: 0,
      document: firstBrand,
      requestId: 'mensa-replayed-draft',
    });
    expect(replayedDraft).toMatchObject({
      rootId: draft.rootId,
      revision: 1,
      contentHash: draft.contentHash,
    });
    await expect(saveConfigurationDraft(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      kind: 'brand',
      schemaVersion: 1,
      expectedRevision: 0,
      document: { ...firstBrand, displayName: 'Stale editor' },
      requestId: 'mensa-stale-draft',
    })).rejects.toMatchObject({
      code: 'configuration_revision_conflict',
    });

    const firstSubmission = await submitConfigurationForModeration(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      kind: 'brand',
      expectedRevision: 1,
      requestId: 'mensa-submit-one',
    });
    expect(firstSubmission.moderationStatus).toBe('pending');
    await expect(
      submitConfigurationForModeration(database, {
        userId: id.distributorOwner,
        distributorOrganizationId: id.distributor,
        kind: 'brand',
        expectedRevision: 1,
        requestId: 'mensa-submit-one-retry',
      })
    ).resolves.toMatchObject({
      submissionId: firstSubmission.submissionId,
      versionId: firstSubmission.versionId,
    });
    await expect(
      client.exec(`
        update app.configuration_versions
           set document = '{"displayName":"tampered"}'
         where id = '${firstSubmission.versionId}'
      `)
    ).rejects.toThrow(/configuration version content is immutable/);

    await decideConfigurationModeration(database, {
      userId: id.partnerOwner,
      distributorOrganizationId: id.distributor,
      submissionId: firstSubmission.submissionId,
      decision: 'approve',
      reason: 'Brand is within Agency policy.',
      requestId: 'mensa-approve-one',
    });
    await expect(
      decideConfigurationModeration(database, {
        userId: id.partnerOwner,
        distributorOrganizationId: id.distributor,
        submissionId: firstSubmission.submissionId,
        decision: 'approve',
        reason: 'Retry of the same moderation decision.',
        requestId: 'mensa-approve-one-retry',
      })
    ).resolves.toMatchObject({
      submissionId: firstSubmission.submissionId,
      status: 'approved',
    });
    await expect(
      publishConfigurationVersion(database, {
        userId: id.distributorOwner,
        distributorOrganizationId: id.distributor,
        kind: 'brand',
        versionId: firstSubmission.versionId,
        requestId: 'mensa-publish-without-entitlement',
      })
    ).rejects.toMatchObject({
      code: 'configuration_not_entitled',
    });

    await issueEntitlementGrant(database, {
      userId: id.partnerOwner,
      subjectOrganizationId: id.distributor,
      featureKey: 'configuration.brand',
      effect: 'allow',
      priority: 50,
      constraints: { limits: { published_versions: 10 } },
      transferBehavior: 'inherit_from_target',
      sourceReference: 'agency:brand:baseline',
      requestId: 'mensa-entitlement-brand',
    });
    const firstPublication = await publishConfigurationVersion(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      kind: 'brand',
      versionId: firstSubmission.versionId,
      reason: 'Initial approved brand',
      requestId: 'mensa-publish-one',
    });
    expect(firstPublication.publicationNumber).toBe(1);
    await expect(
      publishConfigurationVersion(database, {
        userId: id.distributorOwner,
        distributorOrganizationId: id.distributor,
        kind: 'brand',
        versionId: firstSubmission.versionId,
        requestId: 'mensa-publish-one-retry',
      })
    ).resolves.toMatchObject({
      publicationId: firstPublication.publicationId,
      publicationNumber: 1,
    });

    const secondDraft = await saveConfigurationDraft(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      kind: 'brand',
      schemaVersion: 1,
      expectedRevision: 1,
      document: { ...firstBrand, displayName: 'Future Card Two' },
      requestId: 'mensa-draft-two',
    });
    const pendingSecond = await submitConfigurationForModeration(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      kind: 'brand',
      expectedRevision: secondDraft.revision,
      requestId: 'mensa-submit-two',
    });
    const thirdDraft = await saveConfigurationDraft(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      kind: 'brand',
      schemaVersion: 1,
      expectedRevision: 2,
      document: { ...firstBrand, displayName: 'Future Card Three' },
      requestId: 'mensa-draft-three',
    });
    const thirdSubmission = await submitConfigurationForModeration(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      kind: 'brand',
      expectedRevision: thirdDraft.revision,
      requestId: 'mensa-submit-three',
    });
    const statuses = await client.query<{ id: string; status: string }>(`
      select id, status from app.moderation_submissions
       where id in ('${pendingSecond.submissionId}', '${thirdSubmission.submissionId}')
       order by id
    `);
    expect(new Set(statuses.rows.map(({ status }) => status))).toEqual(
      new Set(['pending', 'superseded'])
    );

    await decideConfigurationModeration(database, {
      userId: id.partnerOwner,
      distributorOrganizationId: id.distributor,
      submissionId: thirdSubmission.submissionId,
      decision: 'approve',
      reason: 'Updated brand approved.',
      requestId: 'mensa-approve-three',
    });
    const thirdPublication = await publishConfigurationVersion(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      kind: 'brand',
      versionId: thirdSubmission.versionId,
      reason: 'Approved refresh',
      requestId: 'mensa-publish-three',
    });
    expect(thirdPublication.publicationNumber).toBe(2);

    const rollback = await publishConfigurationVersion(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      kind: 'brand',
      versionId: firstSubmission.versionId,
      reason: 'Rollback after observation',
      requestId: 'mensa-rollback',
    });
    expect(rollback.publicationNumber).toBe(3);
    const publicProjection = await loadPublishedConfigurationProjection(
      database,
      {
        distributorOrganizationId: id.distributor,
        audience: 'public',
      }
    );
    expect(publicProjection.configurations).toHaveLength(1);
    expect(publicProjection.configurations[0]).toMatchObject({
      kind: 'brand',
      publicationNumber: 3,
      document: { displayName: 'Future Card' },
    });
    const publicSiteResolver = createPublicSiteBindingResolver();
    const programPresentation = await database.transaction((transaction) =>
      publicSiteResolver.resolveProgramPresentation!(transaction, {
        ownerOrganizationId: id.distributor,
        siteId: 'd8100000-0000-4000-8000-000000000099',
        siteType: 'distributor',
      })
    );
    expect(programPresentation?.brand).toMatchObject({
      sourceVersionId: firstSubmission.versionId,
      document: {
        displayName: 'Future Card',
        colors: { primary: '#112233', accent: '#AABBCC' },
      },
    });

    const workspace = await loadConfigurationWorkspace(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      requestId: 'mensa-workspace',
    });
    expect(workspace.configurations).toHaveLength(6);
    expect(
      workspace.configurations.find(({ kind }) => kind === 'brand')
    ).toMatchObject({
      draft: { revision: 3 },
      publication: { versionId: firstSubmission.versionId },
    });
  }, 30_000);

  it('keeps an active higher-priority deny fail-closed', async () => {
    await issueEntitlementGrant(database, {
      userId: id.partnerOwner,
      subjectOrganizationId: id.distributor,
      featureKey: 'configuration.operational_settings',
      effect: 'allow',
      priority: 10,
      transferBehavior: 'retain',
      sourceReference: 'agency:settings:allow',
      requestId: 'mensa-settings-allow',
    });
    const denied = await issueEntitlementGrant(database, {
      userId: id.partnerOwner,
      subjectOrganizationId: id.distributor,
      featureKey: 'configuration.operational_settings',
      effect: 'deny',
      priority: 20,
      transferBehavior: 'inherit_from_target',
      sourceReference: 'agency:settings:deny',
      requestId: 'mensa-settings-deny',
    });
    expect(denied.effective).toMatchObject({
      status: 'not_entitled',
      constraints: {},
    });
  });
});
