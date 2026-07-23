import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import { loadOrganizationAuditHistory } from '../../modules/governance-audit';
import { RequestAccessDeniedError } from '../../modules/identity-access';
import { loadAmberOperationsDashboard } from '../../modules/platform-operations';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  partner: 'a8000000-0000-4000-8000-000000000001',
  distributor: 'd8000000-0000-4000-8000-000000000001',
  partnerOwner: 'c8000000-0000-4000-8000-000000000001',
  platformAdmin: 'c8000000-0000-4000-8000-000000000002',
  outsider: 'c8000000-0000-4000-8000-000000000003',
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
      ('${id.partnerOwner}', 'operations-owner@example.test', 'active'),
      ('${id.platformAdmin}', 'operations-platform@example.test', 'active'),
      ('${id.outsider}', 'operations-outsider@example.test', 'active');
    insert into app.organizations (id, type, name, slug)
    values
      ('${id.partner}', 'partner', 'Operations Agency', 'operations-agency'),
      ('${id.distributor}', 'distributor', 'Operations Distributor', 'operations-distributor');
    insert into app.organization_relationships (
      id, type, parent_organization_id, child_organization_id, status, valid_from
    ) values (
      'e8000000-0000-4000-8000-000000000001', 'governs',
      '${id.partner}', '${id.distributor}', 'active', '2026-01-01'
    );
    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values (
      'b8000000-0000-4000-8000-000000000001',
      '${id.partnerOwner}', '${id.partner}', 'active', '2026-01-01'
    );
    insert into app.membership_roles (membership_id, role_template_id)
    values (
      'b8000000-0000-4000-8000-000000000001',
      '20000000-0000-4000-8000-000000000001'
    );
    insert into app.membership_access_scopes (membership_id, scope_type)
    values (
      'b8000000-0000-4000-8000-000000000001',
      'all_governed'
    );
    insert into app.platform_memberships (id, user_id, status, valid_from)
    values (
      'f8000000-0000-4000-8000-000000000001',
      '${id.platformAdmin}', 'active', '2026-01-01'
    );
    insert into app.platform_membership_roles (
      platform_membership_id, role_template_id
    ) values (
      'f8000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001'
    );
    insert into internal.audit_events (
      actor_type, actor_user_id, selected_organization_id, access_path,
      target_type, target_id, action, request_id
    ) values (
      'user', '${id.partnerOwner}', '${id.partner}', 'direct',
      'organization', '${id.partner}', 'organization.profile.updated',
      'operations-audit'
    );
    insert into internal.outbox_jobs (
      type, schema_version, aggregate_type, aggregate_id, payload, payload_hash,
      idempotency_key, status
    ) values (
      'identity.invitation.deliver', 1, 'invitation',
      '88000000-0000-4000-8000-000000000001', '{}', repeat('a', 64),
      'operations:job', 'pending'
    );
  `);
});

afterAll(async () => {
  await client.close();
});

describe('Amber operations projections', () => {
  it('summarizes operational records and exposes only safe audit facts', async () => {
    const model = await loadAmberOperationsDashboard(database, {
      userId: id.platformAdmin,
      requestId: 'operations-dashboard',
    });
    expect(model.canManageJobs).toBe(true);
    expect(model.counts.jobs).toContainEqual({ status: 'pending', count: 1 });
    expect(model.recentAudit[0]).toMatchObject({
      action: 'organization.profile.updated',
      requestId: 'operations-audit',
    });
    expect(JSON.stringify(model)).not.toContain('payload_hash');
    expect(JSON.stringify(model)).not.toContain('beforeMetadata');
  });

  it('scopes organization audit history through local permission decisions', async () => {
    const history = await loadOrganizationAuditHistory(database, {
      userId: id.partnerOwner,
      organizationId: id.partner,
      organizationType: 'partner',
      requestId: 'organization-audit',
    });
    expect(history.events).toHaveLength(1);
    expect(history.events[0]).toMatchObject({
      action: 'organization.profile.updated',
      accessPath: 'direct',
    });
    await expect(
      loadOrganizationAuditHistory(database, {
        userId: id.outsider,
        organizationId: id.partner,
        organizationType: 'partner',
        requestId: 'organization-audit-denied',
      })
    ).rejects.toBeInstanceOf(RequestAccessDeniedError);
  });
});
