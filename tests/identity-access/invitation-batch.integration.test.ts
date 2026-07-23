import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  issueInvitation,
  loadInvitationBatchHistory,
  preflightInvitationBatch,
  submitInvitationBatch,
} from '../../modules/identity-access';
import { HmacInvitationTokenService } from '../../platform/security/invitation-token';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  organization: 'a4000000-0000-4000-8000-000000000001',
  owner: 'c4000000-0000-4000-8000-000000000001',
  member: 'c4000000-0000-4000-8000-000000000002',
};

const tokenService = new HmacInvitationTokenService(
  1,
  new Map([[1, new Uint8Array(32).fill(73)]])
);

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
      ('${id.owner}', 'batch-owner@example.test', 'active'),
      ('${id.member}', 'batch-member@example.test', 'active');
    insert into app.organizations (id, type, name, slug)
    values ('${id.organization}', 'partner', 'Batch Agency', 'batch-agency');
    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values
      ('b4000000-0000-4000-8000-000000000001', '${id.owner}', '${id.organization}', 'active', '2026-01-01'),
      ('b4000000-0000-4000-8000-000000000002', '${id.member}', '${id.organization}', 'active', '2026-01-01');
    insert into app.membership_roles (membership_id, role_template_id)
    values
      ('b4000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001'),
      ('b4000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003');
    insert into app.membership_access_scopes (membership_id, scope_type)
    values
      ('b4000000-0000-4000-8000-000000000001', 'all_governed'),
      ('b4000000-0000-4000-8000-000000000002', 'organization_only');
  `);
}, 30_000);

afterAll(async () => {
  await client.close();
});

describe('invitation batches', () => {
  it('handles mixed rows, replacement, partial decisions, history, and retry replay', async () => {
    const pending = await issueInvitation(database, tokenService, {
      userId: id.owner,
      organizationId: id.organization,
      email: 'pending-batch@example.test',
      roleTemplateId: '20000000-0000-4000-8000-000000000003',
      accessScopeType: 'organization_only',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1_000),
      idempotencyKey: '44000000-0000-4000-8000-000000000001',
      requestId: 'batch-pending-seed',
    });
    const preflight = await preflightInvitationBatch(database, {
      userId: id.owner,
      organizationId: id.organization,
      organizationType: 'partner',
      roleTemplateId: '20000000-0000-4000-8000-000000000003',
      accessScopeType: 'organization_only',
      distributorOrganizationIds: [],
      expiresInDays: 7,
      rows: [
        { clientRowId: 'new', email: 'new-batch@example.test' },
        { clientRowId: 'invalid', email: 'not-an-email' },
        { clientRowId: 'duplicate', email: ' NEW-BATCH@example.test ' },
        { clientRowId: 'member', email: 'batch-member@example.test' },
        { clientRowId: 'pending', email: 'pending-batch@example.test' },
      ],
      requestId: 'batch-preflight',
    });
    expect(preflight.summary).toEqual({
      total: 5,
      ready: 1,
      needsDecision: 1,
      invalid: 2,
      existingMembers: 1,
    });
    expect(
      Object.fromEntries(
        preflight.rows.map(({ clientRowId, status }) => [clientRowId, status])
      )
    ).toEqual({
      new: 'ready_new_user',
      invalid: 'invalid',
      duplicate: 'duplicate_in_batch',
      member: 'existing_member',
      pending: 'pending_invitation',
    });

    const submission = {
      userId: id.owner,
      organizationId: id.organization,
      organizationType: 'partner' as const,
      preflightId: preflight.preflightId,
      rows: [
        { clientRowId: 'pending', decision: 'replace' as const },
        { clientRowId: 'invalid', decision: 'skip' as const },
      ],
      idempotencyKey: '44000000-0000-4000-8000-000000000002',
      requestId: 'batch-submit',
    };
    const result = await submitInvitationBatch(
      database,
      tokenService,
      submission
    );
    expect(result).toEqual({
      batchId: preflight.preflightId,
      status: 'completed',
      summary: { created: 2, resent: 0, skipped: 3, failed: 0 },
    });
    await expect(
      submitInvitationBatch(database, tokenService, submission)
    ).resolves.toEqual(result);

    const history = await loadInvitationBatchHistory(database, {
      userId: id.owner,
      organizationId: id.organization,
      organizationType: 'partner',
      batchId: preflight.preflightId,
      requestId: 'batch-history',
    });
    expect(history.batch).toMatchObject({
      status: 'completed',
      totalRows: 5,
      createdCount: 2,
      skippedCount: 3,
      failedCount: 0,
    });
    expect(history.rows).toHaveLength(5);
    expect(
      history.rows.find(({ email }) => email === 'pending-batch@example.test')
    ).toMatchObject({
      decision: 'replace',
      resultStatus: 'created',
      deliveryStatus: 'pending',
    });

    const replacement = await client.query<{
      status: string;
      superseded_invitation_id: string | null;
    }>(`
      select status, superseded_invitation_id
        from app.invitations
       where id = '${pending.invitationId}'
          or superseded_invitation_id = '${pending.invitationId}'
       order by created_at
    `);
    expect(replacement.rows).toEqual([
      { status: 'revoked', superseded_invitation_id: null },
      { status: 'pending', superseded_invitation_id: pending.invitationId },
    ]);
  });
});
