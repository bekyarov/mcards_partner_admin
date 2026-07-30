import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  changeDistributorVertical,
  createVerticalDraft,
  initialVerticalDefinitions,
  listAvailableVerticals,
  loadPlatformVerticalManagement,
  publishVerticalVersion,
  resolveDistributorExperience,
  retireVertical,
  rolloutVerticalVersion,
} from '../../modules/organizations';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  platformAdmin: 'c9000000-0000-4000-8000-000000000001',
  distributorOwner: 'c9000000-0000-4000-8000-000000000002',
  distributor: 'd9000000-0000-4000-8000-000000000001',
  platformMembership: 'f9000000-0000-4000-8000-000000000001',
  distributorMembership: 'b9000000-0000-4000-8000-000000000001',
};

let client: Awaited<
  ReturnType<typeof createMigratedTestDatabase>
>['client'];
let database: Database;

beforeAll(async () => {
  const testDatabase = await createMigratedTestDatabase();
  client = testDatabase.client;
  database = testDatabase.database as unknown as Database;
  await syncSystemAuthorizationCatalog(database);
  await client.exec(`
    insert into identity.users (id, email, identity_status)
    values
      ('${id.platformAdmin}', 'vertical-platform@example.test', 'active'),
      ('${id.distributorOwner}', 'vertical-owner@example.test', 'active');
    insert into app.organizations (id, type, name, slug)
    values (
      '${id.distributor}', 'distributor',
      'Vertical Test Distributor', 'vertical-test-distributor'
    );
    insert into app.distributor_profiles (
      organization_id, vertical_key, vertical_version_id
    ) values (
      '${id.distributor}',
      'retail',
      '40000000-0000-4000-8000-000000000002'
    );
    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values (
      '${id.distributorMembership}', '${id.distributorOwner}',
      '${id.distributor}', 'active', '2026-01-01'
    );
    insert into app.membership_roles (membership_id, role_template_id)
    values (
      '${id.distributorMembership}',
      '30000000-0000-4000-8000-000000000001'
    );
    insert into app.membership_access_scopes (membership_id, scope_type)
    values ('${id.distributorMembership}', 'organization_only');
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
  await client.close();
});

describe.sequential('vertical catalog lifecycle', () => {
  let publishedVersionId: string;

  it('creates and publishes a new immutable version without changing assignments', async () => {
    const draftDefinition = {
      ...initialVerticalDefinitions.retail,
      presentation: {
        ...initialVerticalDefinitions.retail.presentation,
        label: 'Retail & Commerce',
      },
      terminology: {
        ...initialVerticalDefinitions.retail.terminology,
        memberSingular: 'shopper',
        memberPlural: 'shoppers',
      },
    };
    const draft = await createVerticalDraft(database, {
      userId: id.platformAdmin,
      key: 'retail',
      definition: draftDefinition,
      idempotencyKey: '90000000-0000-4000-8000-000000000001',
      requestId: 'vertical-draft-create',
    });
    expect(draft.version).toBe(3);
    const published = await publishVerticalVersion(database, {
      userId: id.platformAdmin,
      key: 'retail',
      versionId: draft.versionId,
      idempotencyKey: '90000000-0000-4000-8000-000000000002',
      requestId: 'vertical-publish',
    });
    publishedVersionId = published.versionId;

    const model = await loadPlatformVerticalManagement(database, {
      userId: id.platformAdmin,
      requestId: 'vertical-management',
    });
    const retail = model.verticals.find(({ key }) => key === 'retail');
    expect(retail?.currentPublishedVersionId).toBe(publishedVersionId);
    expect(
      retail?.versions.find(
        ({ id }) => id === '40000000-0000-4000-8000-000000000002'
      )
    ).toMatchObject({ status: 'superseded', assignedDistributorCount: 1 });
    expect(
      retail?.versions.find(({ id }) => id === publishedVersionId)
    ).toMatchObject({ status: 'published', assignedDistributorCount: 0 });
  });

  it('rolls a published version out explicitly and resolves the new experience', async () => {
    const rollout = await rolloutVerticalVersion(database, {
      userId: id.platformAdmin,
      key: 'retail',
      versionId: publishedVersionId,
      reason: 'Adopt the shopper terminology after stakeholder approval.',
      idempotencyKey: '90000000-0000-4000-8000-000000000003',
      requestId: 'vertical-rollout',
    });
    expect(rollout.updatedDistributorCount).toBe(1);

    const experience = await resolveDistributorExperience(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      requestId: 'vertical-resolve',
    });
    expect(experience.vertical).toMatchObject({
      key: 'retail',
      versionId: publishedVersionId,
      version: 3,
      label: 'Retail & Commerce',
    });
    expect(experience.terminology.memberPlural).toBe('shoppers');
  });

  it('supports audited assignment changes and excludes retired verticals from new choices', async () => {
    const changed = await changeDistributorVertical(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      verticalKey: 'church',
      reason: 'The program serves a congregation.',
      idempotencyKey: '90000000-0000-4000-8000-000000000004',
      requestId: 'vertical-change',
    });
    expect(changed.verticalVersionId).toBe(
      '41000000-0000-4000-8000-000000000007'
    );
    await retireVertical(database, {
      userId: id.platformAdmin,
      key: 'church',
      reason: 'No longer offered for new Distributor programs.',
      idempotencyKey: '90000000-0000-4000-8000-000000000005',
      requestId: 'vertical-retire',
    });
    const options = await listAvailableVerticals(database, {
      userId: id.distributorOwner,
      selectedOrganizationId: id.distributor,
      selectedOrganizationType: 'distributor',
      requestId: 'vertical-options',
    });
    expect(options.map(({ key }) => key)).not.toContain('church');

    const existingExperience = await resolveDistributorExperience(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      requestId: 'vertical-retired-existing',
    });
    expect(existingExperience.vertical.key).toBe('church');
  });
});
