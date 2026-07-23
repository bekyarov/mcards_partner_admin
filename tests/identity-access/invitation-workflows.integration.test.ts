import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  acceptInvitation,
  InvitationClaimError,
  issueInvitation,
  resendInvitation,
  revokeInvitation,
  runInvitationMaintenance,
} from '../../modules/identity-access';
import { HmacInvitationTokenService } from '../../platform/security/invitation-token';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  organization: 'a3000000-0000-4000-8000-000000000001',
  owner: 'c3000000-0000-4000-8000-000000000001',
  invitee: 'c3000000-0000-4000-8000-000000000002',
  otherUser: 'c3000000-0000-4000-8000-000000000003',
};

const tokenService = new HmacInvitationTokenService(
  1,
  new Map([[1, new Uint8Array(32).fill(37)]])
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
      ('${id.owner}', 'invite-owner@example.test', 'active'),
      ('${id.invitee}', 'existing-invitee@example.test', 'active'),
      ('${id.otherUser}', 'wrong-invitee@example.test', 'active');

    insert into app.organizations (id, type, name, slug)
    values ('${id.organization}', 'partner', 'Invitation Agency', 'invitation-agency');

    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values (
      'b3000000-0000-4000-8000-000000000001',
      '${id.owner}', '${id.organization}', 'active', '2026-01-01'
    );
    insert into app.membership_roles (membership_id, role_template_id)
    values (
      'b3000000-0000-4000-8000-000000000001',
      '20000000-0000-4000-8000-000000000001'
    );
    insert into app.membership_access_scopes (membership_id, scope_type)
    values (
      'b3000000-0000-4000-8000-000000000001', 'all_governed'
    );
  `);
}, 30_000);

afterAll(async () => {
  await client.close();
});

describe('invitation workflows', () => {
  it('binds existing users, rotates tokens, accepts once, and preserves the grant', async () => {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1_000);
    const issued = await issueInvitation(database, tokenService, {
      userId: id.owner,
      organizationId: id.organization,
      email: ' Existing-Invitee@Example.Test ',
      roleTemplateId: '20000000-0000-4000-8000-000000000003',
      accessScopeType: 'organization_only',
      expiresAt,
      idempotencyKey: '33000000-0000-4000-8000-000000000001',
      requestId: 'invitation-create',
    });
    const firstToken = await tokenService.materialize(
      issued.invitationId,
      1,
      1
    );
    await expect(
      acceptInvitation(database, {
        userId: id.otherUser,
        token: firstToken.token,
        requestId: 'invitation-wrong-user',
      })
    ).rejects.toBeInstanceOf(InvitationClaimError);

    const resent = await resendInvitation(database, tokenService, {
      userId: id.owner,
      organizationId: id.organization,
      organizationType: 'partner',
      invitationId: issued.invitationId,
      expiresAt,
      idempotencyKey: '33000000-0000-4000-8000-000000000002',
      requestId: 'invitation-resend',
    });
    expect(resent.tokenVersion).toBe(2);
    await expect(
      acceptInvitation(database, {
        userId: id.invitee,
        token: firstToken.token,
        requestId: 'invitation-old-token',
      })
    ).rejects.toBeInstanceOf(InvitationClaimError);

    const currentToken = await tokenService.materialize(
      issued.invitationId,
      2,
      1
    );
    const accepted = await acceptInvitation(database, {
      userId: id.invitee,
      token: currentToken.token,
      requestId: 'invitation-accept',
    });
    await expect(
      acceptInvitation(database, {
        userId: id.invitee,
        token: currentToken.token,
        requestId: 'invitation-accept-replay',
      })
    ).resolves.toEqual(accepted);

    const grant = await client.query<{
      role_template_id: string;
      scope_type: string;
    }>(`
      select role.role_template_id, scope.scope_type
        from app.membership_roles role
        join app.membership_access_scopes scope
          on scope.membership_id = role.membership_id
       where role.membership_id = '${accepted.membershipId}'
    `);
    expect(grant.rows).toEqual([
      {
        role_template_id: '20000000-0000-4000-8000-000000000003',
        scope_type: 'organization_only',
      },
    ]);
  });

  it('revokes pending invitations idempotently and keeps audit rows append-only', async () => {
    const issued = await issueInvitation(database, tokenService, {
      userId: id.owner,
      organizationId: id.organization,
      email: 'revoked@example.test',
      roleTemplateId: '20000000-0000-4000-8000-000000000003',
      accessScopeType: 'organization_only',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      idempotencyKey: '33000000-0000-4000-8000-000000000003',
      requestId: 'invitation-create-revoked',
    });
    const input = {
      userId: id.owner,
      organizationId: id.organization,
      organizationType: 'partner' as const,
      invitationId: issued.invitationId,
      idempotencyKey: '33000000-0000-4000-8000-000000000004',
      requestId: 'invitation-revoke',
    };
    await expect(revokeInvitation(database, input)).resolves.toMatchObject({
      status: 'revoked',
    });
    await expect(revokeInvitation(database, input)).resolves.toMatchObject({
      status: 'revoked',
    });

    const audit = await client.query<{ id: string }>(
      `select id from internal.audit_events
        where target_id = '${issued.invitationId}'
          and action = 'invitation.revoked'`
    );
    expect(audit.rows).toHaveLength(1);
    await expect(
      client.exec(
        `update internal.audit_events set action = 'tampered'
          where id = '${audit.rows[0]!.id}'`
      )
    ).rejects.toThrow(/append-only/);
    await expect(
      client.exec(
        `delete from internal.audit_events where id = '${audit.rows[0]!.id}'`
      )
    ).rejects.toThrow(/append-only/);
  });

  it('expires bounded delivery candidates and cancels their jobs', async () => {
    await client.exec(`
      insert into app.invitations (
        id, organization_id, normalized_email, role_template_id,
        access_scope_type, token_hash, token_version, token_key_version,
        status, expires_at, invited_by_user_id, created_at,
        created_by_user_id, updated_by_user_id
      ) values (
        'e3000000-0000-4000-8000-000000000001',
        '${id.organization}', 'expired@example.test',
        '20000000-0000-4000-8000-000000000003',
        'organization_only', repeat('a', 64), 1, 1, 'pending',
        current_timestamp - interval '1 minute', '${id.owner}',
        current_timestamp - interval '1 day', '${id.owner}', '${id.owner}'
      );
      insert into internal.outbox_jobs (
        id, type, schema_version, aggregate_type, aggregate_id,
        organization_id, payload, payload_hash, idempotency_key, status
      ) values (
        'f3000000-0000-4000-8000-000000000001',
        'identity.invitation.deliver', 1, 'invitation',
        'e3000000-0000-4000-8000-000000000001', '${id.organization}',
        '{"invitationId":"e3000000-0000-4000-8000-000000000001"}',
        repeat('b', 64), 'maintenance-expired-invitation', 'pending'
      );
    `);
    await expect(
      runInvitationMaintenance(database, { limit: 10 })
    ).resolves.toMatchObject({ expired: 1 });
    const result = await client.query<{
      invitation_status: string;
      job_status: string;
      error_code: string;
    }>(`
      select invitation.status as invitation_status,
             job.status as job_status,
             job.last_error_code as error_code
        from app.invitations invitation
        join internal.outbox_jobs job
          on job.aggregate_id = invitation.id::text
       where invitation.id = 'e3000000-0000-4000-8000-000000000001'
    `);
    expect(result.rows[0]).toEqual({
      invitation_status: 'expired',
      job_status: 'cancelled',
      error_code: 'invitation_expired',
    });
  });
});
