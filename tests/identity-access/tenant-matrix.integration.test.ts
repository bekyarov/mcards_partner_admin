import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  authorizePermission,
  RequestAccessDeniedError,
} from '../../modules/identity-access/domain/authorization';
import { listAccessibleWorkspaces } from '../../modules/identity-access/application/accessible-workspaces';
import { resolveRequestContext } from '../../modules/identity-access/application/request-context';
import { updateMembershipGrant } from '../../modules/identity-access/application/update-membership-grant';
import { updateMembershipValidity } from '../../modules/identity-access/application/membership-lifecycle';
import { MembershipManagementError } from '../../modules/identity-access/application/manage-membership';
import { loadOrganizationSettings } from '../../modules/organizations/application/organization-management';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  agencyA: 'a0000000-0000-4000-8000-000000000001',
  agencyB: 'a0000000-0000-4000-8000-000000000002',
  distributorA1: 'd0000000-0000-4000-8000-000000000001',
  distributorA2: 'd0000000-0000-4000-8000-000000000002',
  distributorB1: 'd0000000-0000-4000-8000-000000000003',
  inheritedUser: 'c0000000-0000-4000-8000-000000000001',
  selectedUser: 'c0000000-0000-4000-8000-000000000002',
  directUser: 'c0000000-0000-4000-8000-000000000003',
  unrelatedUser: 'c0000000-0000-4000-8000-000000000004',
  expiredUser: 'c0000000-0000-4000-8000-000000000005',
  platformUser: 'c0000000-0000-4000-8000-000000000006',
  disabledUser: 'c0000000-0000-4000-8000-000000000007',
};

let client: Awaited<ReturnType<typeof createMigratedTestDatabase>>['client'];
let database: Database;

beforeAll(async () => {
  const testDatabase = await createMigratedTestDatabase();
  client = testDatabase.client;
  database = testDatabase.database as unknown as Database;
  await syncSystemAuthorizationCatalog(database);

  await client.exec(`
    insert into identity.users (id, email, identity_status, disabled_at)
    values
      ('${id.inheritedUser}', 'inherited@example.test', 'active', null),
      ('${id.selectedUser}', 'selected@example.test', 'active', null),
      ('${id.directUser}', 'direct@example.test', 'active', null),
      ('${id.unrelatedUser}', 'unrelated@example.test', 'active', null),
      ('${id.expiredUser}', 'expired@example.test', 'active', null),
      ('${id.platformUser}', 'platform@example.test', 'active', null),
      ('${id.disabledUser}', 'disabled@example.test', 'disabled', current_timestamp);

    insert into app.organizations (id, type, name, slug)
    values
      ('${id.agencyA}', 'partner', 'Agency A', 'agency-a'),
      ('${id.agencyB}', 'partner', 'Agency B', 'agency-b'),
      ('${id.distributorA1}', 'distributor', 'Distributor A1', 'distributor-a1'),
      ('${id.distributorA2}', 'distributor', 'Distributor A2', 'distributor-a2'),
      ('${id.distributorB1}', 'distributor', 'Distributor B1', 'distributor-b1');

    insert into app.distributor_profiles (
      organization_id, vertical_key, vertical_version_id
    ) values
      ('${id.distributorA1}', 'general', '40000000-0000-4000-8000-000000000001'),
      ('${id.distributorA2}', 'retail', '40000000-0000-4000-8000-000000000002'),
      ('${id.distributorB1}', 'membership', '40000000-0000-4000-8000-000000000004');

    insert into app.organization_relationships (
      id, type, parent_organization_id, child_organization_id, status, valid_from
    ) values
      ('e0000000-0000-4000-8000-000000000001', 'governs', '${id.agencyA}', '${id.distributorA1}', 'active', '2026-01-01'),
      ('e0000000-0000-4000-8000-000000000002', 'governs', '${id.agencyA}', '${id.distributorA2}', 'active', '2026-01-01'),
      ('e0000000-0000-4000-8000-000000000003', 'governs', '${id.agencyB}', '${id.distributorB1}', 'active', '2026-01-01');

    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from, valid_until
    ) values
      ('b0000000-0000-4000-8000-000000000001', '${id.inheritedUser}', '${id.agencyA}', 'active', '2026-01-01', null),
      ('b0000000-0000-4000-8000-000000000002', '${id.selectedUser}', '${id.agencyA}', 'active', '2026-01-01', null),
      ('b0000000-0000-4000-8000-000000000003', '${id.directUser}', '${id.distributorA2}', 'active', '2026-01-01', null),
      ('b0000000-0000-4000-8000-000000000004', '${id.unrelatedUser}', '${id.agencyB}', 'active', '2026-01-01', null),
      ('b0000000-0000-4000-8000-000000000005', '${id.expiredUser}', '${id.distributorA1}', 'active', '2026-01-01', '2026-02-01'),
      ('b0000000-0000-4000-8000-000000000006', '${id.disabledUser}', '${id.agencyA}', 'active', '2026-01-01', null);

    insert into app.membership_roles (membership_id, role_template_id)
    values
      ('b0000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'),
      ('b0000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002'),
      ('b0000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000002'),
      ('b0000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000002'),
      ('b0000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000002'),
      ('b0000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000002');

    insert into app.membership_access_scopes (membership_id, scope_type)
    values
      ('b0000000-0000-4000-8000-000000000001', 'all_governed'),
      ('b0000000-0000-4000-8000-000000000002', 'selected_distributors'),
      ('b0000000-0000-4000-8000-000000000003', 'organization_only'),
      ('b0000000-0000-4000-8000-000000000004', 'all_governed'),
      ('b0000000-0000-4000-8000-000000000005', 'organization_only'),
      ('b0000000-0000-4000-8000-000000000006', 'all_governed');

    insert into app.membership_scope_distributors (
      membership_id, distributor_organization_id
    ) values (
      'b0000000-0000-4000-8000-000000000002', '${id.distributorA1}'
    );

    insert into app.platform_memberships (id, user_id, status, valid_from)
    values (
      'f0000000-0000-4000-8000-000000000001',
      '${id.platformUser}', 'active', '2026-01-01'
    );
    insert into app.platform_membership_roles (
      platform_membership_id, role_template_id
    ) values (
      'f0000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001'
    );
  `);
}, 30_000);

afterAll(async () => {
  await client.close();
});

describe('database-backed tenant matrix', () => {
  it('materializes navigation workspaces without widening tenant scope', async () => {
    const summarize = (workspaces: Awaited<ReturnType<typeof listAccessibleWorkspaces>>) =>
      workspaces.map((workspace) => ({
        organizationId: workspace.organizationId,
        accessPaths: workspace.accessPaths,
        governingPartnerOrganizationId:
          workspace.governingPartnerOrganizationId,
      }));

    await expect(
      listAccessibleWorkspaces(database, id.inheritedUser).then(summarize)
    ).resolves.toEqual([
      {
        organizationId: id.distributorA1,
        accessPaths: ['inherited'],
        governingPartnerOrganizationId: id.agencyA,
      },
      {
        organizationId: id.distributorA2,
        accessPaths: ['inherited'],
        governingPartnerOrganizationId: id.agencyA,
      },
      {
        organizationId: id.agencyA,
        accessPaths: ['direct'],
        governingPartnerOrganizationId: null,
      },
    ]);

    const selected = await listAccessibleWorkspaces(database, id.selectedUser);
    expect(selected.map(({ organizationId }) => organizationId)).toEqual([
      id.distributorA1,
      id.agencyA,
    ]);

    const platform = await listAccessibleWorkspaces(database, id.platformUser);
    expect(platform).toHaveLength(5);
    expect(platform.every(({ accessPaths }) => accessPaths.includes('platform')))
      .toBe(true);

    await expect(
      listAccessibleWorkspaces(database, id.disabledUser)
    ).resolves.toEqual([]);
  });

  it('resolves inherited, selected, direct, and platform access explicitly', async () => {
    const inherited = await resolveRequestContext(database, {
      userId: id.inheritedUser,
      selectedOrganizationId: id.distributorA2,
    });
    expect(inherited.directAccess).toBeNull();
    expect(inherited.inheritedAccess?.governingPartnerOrganizationId).toBe(
      id.agencyA
    );
    expect(
      authorizePermission(inherited, 'distributor.organization.read').path
    ).toBe('inherited');

    await expect(
      resolveRequestContext(database, {
        userId: id.selectedUser,
        selectedOrganizationId: id.distributorA1,
      })
    ).resolves.toMatchObject({
      inheritedAccess: { accessScopeType: 'selected_distributors' },
    });
    await expect(
      resolveRequestContext(database, {
        userId: id.selectedUser,
        selectedOrganizationId: id.distributorA2,
      })
    ).rejects.toBeInstanceOf(RequestAccessDeniedError);

    await expect(
      resolveRequestContext(database, {
        userId: id.directUser,
        selectedOrganizationId: id.distributorA2,
      })
    ).resolves.toMatchObject({
      directAccess: { path: 'direct' },
    });

    await expect(
      resolveRequestContext(database, {
        userId: id.platformUser,
        selectedOrganizationId: id.distributorB1,
      })
    ).resolves.toMatchObject({
      platformAccess: { path: 'platform' },
    });
  });

  it.each([
    ['unrelated tenant', id.unrelatedUser],
    ['expired membership', id.expiredUser],
    ['disabled identity', id.disabledUser],
  ])('denies %s access', async (_case, userId) => {
    await expect(
      resolveRequestContext(database, {
        userId,
        selectedOrganizationId: id.distributorA1,
      })
    ).rejects.toBeInstanceOf(RequestAccessDeniedError);
  });

  it('repeats tenant scope inside organization repositories', async () => {
    await expect(
      loadOrganizationSettings(database, {
        userId: id.inheritedUser,
        organizationId: id.distributorA1,
        organizationType: 'distributor',
        requestId: 'matrix-allowed',
      })
    ).resolves.toMatchObject({
      id: id.distributorA1,
      type: 'distributor',
    });

    await expect(
      loadOrganizationSettings(database, {
        userId: id.inheritedUser,
        organizationId: id.distributorB1,
        organizationType: 'distributor',
        requestId: 'matrix-denied',
      })
    ).rejects.toBeInstanceOf(RequestAccessDeniedError);
  });

  it('proves a non-owner runtime role cannot bypass forced RLS', async () => {
    await client.exec(`
      create role app_runtime_test
        nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
      grant usage on schema app to app_runtime_test;
      grant select on
        app.organization_memberships,
        app.membership_roles,
        app.membership_access_scopes,
        app.membership_scope_distributors
      to app_runtime_test;
      set role app_runtime_test;
    `);
    try {
      const role = await client.query<{ bypass: boolean }>(
        `select rolbypassrls as bypass
           from pg_roles
          where rolname = 'app_runtime_test'`
      );
      expect(role.rows[0]?.bypass).toBe(false);
      const invisible = await client.query<{ count: number }>(
        `select count(*)::int as count
           from app.organization_memberships`
      );
      expect(invisible.rows[0]?.count).toBe(0);
    } finally {
      await client.exec('reset role');
    }
  });

  it('enforces role, scope, and validity assignment ceilings', async () => {
    await expect(
      updateMembershipGrant(database, {
        userId: id.inheritedUser,
        organizationId: id.agencyA,
        organizationType: 'partner',
        membershipId: 'b0000000-0000-4000-8000-000000000002',
        roleTemplateIds: ['20000000-0000-4000-8000-000000000001'],
        accessScopeType: 'all_governed',
        distributorOrganizationIds: [],
        idempotencyKey: '42b1faf2-a485-4975-acf6-1f8ac5b88e18',
        requestId: 'matrix-owner-ceiling',
      })
    ).rejects.toBeInstanceOf(RequestAccessDeniedError);

    await expect(
      updateMembershipGrant(database, {
        userId: id.inheritedUser,
        organizationId: id.agencyA,
        organizationType: 'partner',
        membershipId: 'b0000000-0000-4000-8000-000000000002',
        roleTemplateIds: ['20000000-0000-4000-8000-000000000002'],
        accessScopeType: 'selected_distributors',
        distributorOrganizationIds: [id.distributorB1],
        idempotencyKey: 'f5f50a32-4bb7-450c-840a-54570212303c',
        requestId: 'matrix-scope-ceiling',
      })
    ).rejects.toBeInstanceOf(MembershipManagementError);

    await expect(
      updateMembershipValidity(database, {
        userId: id.inheritedUser,
        organizationId: id.agencyA,
        organizationType: 'partner',
        membershipId: 'b0000000-0000-4000-8000-000000000002',
        validUntil: new Date('2035-01-01T00:00:00.000Z'),
        idempotencyKey: '89f34cb2-05c8-49b8-8e35-cc03f7f1f64c',
        requestId: 'matrix-validity-ceiling',
      })
    ).rejects.toBeInstanceOf(MembershipManagementError);
  });
});
