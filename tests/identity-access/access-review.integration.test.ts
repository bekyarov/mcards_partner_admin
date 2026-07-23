import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  AccessReviewInvariantError,
  decideAccessReviewItem,
  loadAccessReviews,
  openAccessReview,
} from '../../modules/identity-access';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  organization: 'a1000000-0000-4000-8000-000000000001',
  otherOrganization: 'a1000000-0000-4000-8000-000000000002',
  owner: 'c1000000-0000-4000-8000-000000000001',
  member: 'c1000000-0000-4000-8000-000000000002',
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
      ('${id.owner}', 'review-owner@example.test', 'active'),
      ('${id.member}', 'review-member@example.test', 'active');

    insert into app.organizations (id, type, name, slug)
    values
      ('${id.organization}', 'partner', 'Review Agency', 'review-agency'),
      ('${id.otherOrganization}', 'partner', 'Other Agency', 'other-review-agency');

    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values
      ('b1000000-0000-4000-8000-000000000001', '${id.owner}', '${id.organization}', 'active', '2026-01-01'),
      ('b1000000-0000-4000-8000-000000000002', '${id.member}', '${id.organization}', 'active', '2026-01-01');

    insert into app.membership_roles (membership_id, role_template_id)
    values
      ('b1000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001'),
      ('b1000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003');

    insert into app.membership_access_scopes (membership_id, scope_type)
    values
      ('b1000000-0000-4000-8000-000000000001', 'all_governed'),
      ('b1000000-0000-4000-8000-000000000002', 'organization_only');
  `);
}, 30_000);

afterAll(async () => {
  await client.close();
});

describe('durable access reviews', () => {
  it('snapshots grants, records decisions, completes, audits, and replays safely', async () => {
    const dueAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1_000);
    const opened = await openAccessReview(database, {
      userId: id.owner,
      organizationId: id.organization,
      organizationType: 'partner',
      periodStartedAt: new Date('2026-01-01T00:00:00.000Z'),
      dueAt,
      idempotencyKey: '11000000-0000-4000-8000-000000000001',
      requestId: 'review-open-correlation',
    });
    await expect(
      openAccessReview(database, {
        userId: id.owner,
        organizationId: id.organization,
        organizationType: 'partner',
        periodStartedAt: new Date('2026-01-01T00:00:00.000Z'),
        dueAt,
        idempotencyKey: '11000000-0000-4000-8000-000000000001',
        requestId: 'review-open-replay',
      })
    ).resolves.toEqual(opened);

    const [review] = await loadAccessReviews(database, {
      userId: id.owner,
      organizationId: id.organization,
      organizationType: 'partner',
      requestId: 'review-load',
    });
    expect(review).toMatchObject({
      id: opened.reviewId,
      status: 'open',
      escalation: 'on_track',
    });
    expect(review.items).toHaveLength(2);
    expect(review.items[0]?.snapshot).toEqual(
      expect.objectContaining({
        roleTemplateKeys: expect.any(Array),
        distributorOrganizationIds: expect.any(Array),
      })
    );

    await decideAccessReviewItem(database, {
      userId: id.owner,
      organizationId: id.organization,
      organizationType: 'partner',
      reviewId: opened.reviewId,
      itemId: review.items[0]!.id,
      decision: 'retain',
      idempotencyKey: '11000000-0000-4000-8000-000000000002',
      requestId: 'review-retain',
    });
    await decideAccessReviewItem(database, {
      userId: id.owner,
      organizationId: id.organization,
      organizationType: 'partner',
      reviewId: opened.reviewId,
      itemId: review.items[1]!.id,
      decision: 'change_requested',
      reason: 'Reduce access to the minimum operational role.',
      idempotencyKey: '11000000-0000-4000-8000-000000000003',
      requestId: 'review-change',
    });

    const [completed] = await loadAccessReviews(database, {
      userId: id.owner,
      organizationId: id.organization,
      organizationType: 'partner',
      requestId: 'review-load-completed',
    });
    expect(completed).toMatchObject({
      status: 'completed',
      summary: { retain: 1, revoke_requested: 0, change_requested: 1 },
    });

    const audit = await client.query<{ action: string; request_id: string }>(
      `select action, request_id
         from internal.audit_events
        where selected_organization_id = '${id.organization}'
          and action like 'access_review.%'
        order by occurred_at`
    );
    expect(audit.rows.map(({ action }) => action)).toEqual([
      'access_review.opened',
      'access_review.item_decided',
      'access_review.item_decided',
    ]);
    expect(audit.rows[0]?.request_id).toBe('review-open-correlation');
  });

  it('rejects invalid decisions and cross-tenant review identifiers', async () => {
    await expect(
      decideAccessReviewItem(database, {
        userId: id.owner,
        organizationId: id.otherOrganization,
        organizationType: 'partner',
        reviewId: crypto.randomUUID(),
        itemId: crypto.randomUUID(),
        decision: 'revoke_requested',
        idempotencyKey: '11000000-0000-4000-8000-000000000004',
        requestId: 'review-cross-tenant',
      })
    ).rejects.toThrow();

    await expect(
      openAccessReview(database, {
        userId: id.owner,
        organizationId: id.organization,
        organizationType: 'partner',
        periodStartedAt: new Date(),
        dueAt: new Date(Date.now() + 91 * 24 * 60 * 60 * 1_000),
        idempotencyKey: '11000000-0000-4000-8000-000000000005',
        requestId: 'review-invalid-due',
      })
    ).rejects.toBeInstanceOf(AccessReviewInvariantError);
  });
});
