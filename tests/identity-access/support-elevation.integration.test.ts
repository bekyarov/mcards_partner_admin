import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  authorizePermission,
  RequestAccessDeniedError,
} from '../../modules/identity-access/domain/authorization';
import {
  decideSupportElevation,
  requestSupportElevation,
  revokeOwnSupportElevation,
  SupportElevationError,
} from '../../modules/identity-access/application/support-elevation';
import { resolveRequestContext } from '../../modules/identity-access/application/request-context';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  requester: 'c2000000-0000-4000-8000-000000000001',
  approver: 'c2000000-0000-4000-8000-000000000002',
  organization: 'd2000000-0000-4000-8000-000000000001',
  otherOrganization: 'd2000000-0000-4000-8000-000000000002',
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
      ('${id.requester}', 'support@example.test', 'active'),
      ('${id.approver}', 'support-approver@example.test', 'active');

    insert into app.organizations (id, type, name, slug)
    values
      ('${id.organization}', 'distributor', 'Supported Distributor', 'supported-distributor'),
      ('${id.otherOrganization}', 'distributor', 'Other Distributor', 'other-distributor');

    insert into app.platform_memberships (id, user_id, status, valid_from)
    values
      ('f2000000-0000-4000-8000-000000000001', '${id.requester}', 'active', '2026-01-01'),
      ('f2000000-0000-4000-8000-000000000002', '${id.approver}', 'active', '2026-01-01');

    insert into app.platform_membership_roles (
      platform_membership_id, role_template_id
    ) values
      ('f2000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002'),
      ('f2000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001');
  `);
}, 30_000);

afterAll(async () => {
  await client.close();
});

describe('support elevation', () => {
  it('rejects unbounded profiles and requires a separate approver', async () => {
    await expect(
      requestSupportElevation(database, {
        userId: id.requester,
        organizationId: id.organization,
        profile: 'platform_admin' as 'read_only',
        reason: 'Invalid excessive permission profile',
        durationMinutes: 30,
        idempotencyKey: '22000000-0000-4000-8000-000000000001',
        requestId: 'support-invalid-profile',
      })
    ).rejects.toBeInstanceOf(SupportElevationError);

    const requested = await requestSupportElevation(database, {
      userId: id.approver,
      organizationId: id.organization,
      profile: 'read_only',
      reason: 'Investigate a customer-reported read path.',
      durationMinutes: 30,
      idempotencyKey: '22000000-0000-4000-8000-000000000002',
      requestId: 'support-self-request',
    });
    await expect(
      decideSupportElevation(database, {
        userId: id.approver,
        elevationRequestId: requested.requestId,
        action: 'approve',
        idempotencyKey: '22000000-0000-4000-8000-000000000003',
        requestId: 'support-self-approve',
      })
    ).rejects.toBeInstanceOf(SupportElevationError);
  });

  it('limits access to one tenant and reevaluates expiry and revocation', async () => {
    const requested = await requestSupportElevation(database, {
      userId: id.requester,
      organizationId: id.organization,
      profile: 'read_only',
      reason: 'Inspect distributor configuration for an active incident.',
      durationMinutes: 30,
      idempotencyKey: '22000000-0000-4000-8000-000000000004',
      requestId: 'support-request',
    });
    await decideSupportElevation(database, {
      userId: id.approver,
      elevationRequestId: requested.requestId,
      action: 'approve',
      reason: 'Incident scope and duration verified.',
      idempotencyKey: '22000000-0000-4000-8000-000000000005',
      requestId: 'support-approve',
    });

    const elevated = await resolveRequestContext(database, {
      userId: id.requester,
      selectedOrganizationId: id.organization,
    });
    expect(
      authorizePermission(elevated, 'distributor.configuration.read')
    ).toMatchObject({ path: 'platform', assignabilityRank: 20 });

    const otherTenant = await resolveRequestContext(database, {
      userId: id.requester,
      selectedOrganizationId: id.otherOrganization,
    });
    expect(() =>
      authorizePermission(otherTenant, 'distributor.configuration.read')
    ).toThrow(RequestAccessDeniedError);

    await revokeOwnSupportElevation(database, {
      userId: id.requester,
      elevationRequestId: requested.requestId,
      reason: 'Support work completed.',
      idempotencyKey: '22000000-0000-4000-8000-000000000006',
      requestId: 'support-revoke',
    });
    const revoked = await resolveRequestContext(database, {
      userId: id.requester,
      selectedOrganizationId: id.organization,
    });
    expect(() =>
      authorizePermission(revoked, 'distributor.configuration.read')
    ).toThrow(RequestAccessDeniedError);

    await client.exec(`
      insert into app.support_elevation_requests (
        id, requester_user_id, organization_id, profile, status, reason,
        duration_minutes, assignability_rank, requested_at,
        created_by_user_id, updated_by_user_id
      ) values (
        'e2000000-0000-4000-8000-000000000001',
        '${id.requester}', '${id.organization}', 'read_only', 'requested',
        'Previously approved short-lived diagnostic access', 15, 0,
        current_timestamp - interval '16 minutes', '${id.requester}', '${id.requester}'
      );
      insert into app.support_elevation_permissions (request_id, permission_key)
      values (
        'e2000000-0000-4000-8000-000000000001',
        'distributor.configuration.read'
      );
      update app.support_elevation_requests
         set status = 'approved',
             approved_by_user_id = '${id.approver}',
             approved_at = current_timestamp - interval '16 minutes',
             expires_at = current_timestamp - interval '1 minute',
             updated_by_user_id = '${id.approver}'
       where id = 'e2000000-0000-4000-8000-000000000001';
    `);
    const expired = await resolveRequestContext(database, {
      userId: id.requester,
      selectedOrganizationId: id.organization,
    });
    expect(() =>
      authorizePermission(expired, 'distributor.configuration.read')
    ).toThrow(RequestAccessDeniedError);
  });
});
