import {
  and,
  asc,
  desc,
  eq,
  inArray,
  ne,
  sql,
} from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { users } from '@/lib/db/schema/auth';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import type { OrganizationType } from '@/modules/organizations/domain/organization';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import {
  AccessReviewInvariantError,
  accessReviewEscalationState,
  canCompleteAccessReview,
  type AccessReviewDecision,
} from '../domain/access-review';
import {
  accessReviewItems,
  accessReviews,
  membershipAccessScopes,
  membershipRoles,
  membershipScopeDistributors,
  organizationMemberships,
  roleTemplates,
} from '../infrastructure/db/schema';
import { withAuthorizedRequest } from './request-context';

const DAY_MS = 24 * 60 * 60 * 1_000;

export async function openAccessReview(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    organizationType: OrganizationType;
    periodStartedAt: Date;
    dueAt: Date;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const now = new Date();
  if (
    Number.isNaN(input.periodStartedAt.getTime())
    || Number.isNaN(input.dueAt.getTime())
    || input.periodStartedAt.getTime() > now.getTime()
    || input.dueAt.getTime() <= now.getTime()
    || input.dueAt.getTime() > now.getTime() + 90 * DAY_MS
  ) {
    throw new AccessReviewInvariantError(
      'Access-review period or due date is invalid'
    );
  }

  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: `${input.organizationType}.members.manage`,
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== input.organizationType) {
        throw new AccessReviewInvariantError('Organization type does not match');
      }
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.organizationId,
        operation: 'access_review.open',
        key: input.idempotencyKey,
        request: {
          periodStartedAt: input.periodStartedAt.toISOString(),
          dueAt: input.dueAt.toISOString(),
        },
        expiresAt: new Date(now.getTime() + DAY_MS),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed' || !claim.resourceId) {
          throw new AccessReviewInvariantError('Access review is incomplete');
        }
        return { reviewId: claim.resourceId, status: 'open' as const };
      }

      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`access-review:${input.organizationId}`}, 0))`
      );
      const existing = await transaction
        .select({ id: accessReviews.id })
        .from(accessReviews)
        .where(
          and(
            eq(accessReviews.organizationId, input.organizationId),
            eq(accessReviews.status, 'open')
          )
        )
        .limit(1);
      if (existing[0]) {
        throw new AccessReviewInvariantError(
          'An access review is already open for this organization'
        );
      }

      const membershipRows = await transaction
        .select({
          id: organizationMemberships.id,
          userId: organizationMemberships.userId,
          validFrom: organizationMemberships.validFrom,
          validUntil: organizationMemberships.validUntil,
          roleKey: roleTemplates.key,
          accessScopeType: membershipAccessScopes.scopeType,
        })
        .from(organizationMemberships)
        .leftJoin(
          membershipRoles,
          eq(membershipRoles.membershipId, organizationMemberships.id)
        )
        .leftJoin(
          roleTemplates,
          eq(roleTemplates.id, membershipRoles.roleTemplateId)
        )
        .leftJoin(
          membershipAccessScopes,
          eq(
            membershipAccessScopes.membershipId,
            organizationMemberships.id
          )
        )
        .where(
          and(
            eq(organizationMemberships.organizationId, input.organizationId),
            ne(organizationMemberships.status, 'ended')
          )
        )
        .orderBy(asc(organizationMemberships.createdAt));
      const membershipIds = [...new Set(membershipRows.map(({ id }) => id))];
      if (membershipIds.length === 0) {
        throw new AccessReviewInvariantError(
          'An active organization must have reviewable memberships'
        );
      }
      const selectedRows = await transaction
        .select({
          membershipId: membershipScopeDistributors.membershipId,
          distributorOrganizationId:
            membershipScopeDistributors.distributorOrganizationId,
        })
        .from(membershipScopeDistributors)
        .where(
          inArray(membershipScopeDistributors.membershipId, membershipIds)
        );

      const grouped = new Map<
        string,
        {
          userId: string;
          validFrom: Date;
          validUntil: Date | null;
          roleTemplateKeys: string[];
          accessScopeType:
            | 'organization_only'
            | 'all_governed'
            | 'selected_distributors'
            | null;
          distributorOrganizationIds: string[];
        }
      >();
      for (const row of membershipRows) {
        const current = grouped.get(row.id) ?? {
          userId: row.userId,
          validFrom: row.validFrom,
          validUntil: row.validUntil,
          roleTemplateKeys: [],
          accessScopeType: row.accessScopeType,
          distributorOrganizationIds: [],
        };
        if (row.roleKey && !current.roleTemplateKeys.includes(row.roleKey)) {
          current.roleTemplateKeys.push(row.roleKey);
        }
        grouped.set(row.id, current);
      }
      for (const selected of selectedRows) {
        grouped
          .get(selected.membershipId)
          ?.distributorOrganizationIds.push(
            selected.distributorOrganizationId
          );
      }

      const reviewId = crypto.randomUUID();
      await transaction.insert(accessReviews).values({
        id: reviewId,
        organizationId: input.organizationId,
        status: 'open',
        periodStartedAt: input.periodStartedAt,
        openedAt: now,
        dueAt: input.dueAt,
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });
      await transaction.insert(accessReviewItems).values(
        [...grouped.entries()].map(([membershipId, item]) => ({
          reviewId,
          membershipId,
          subjectUserId: item.userId,
          snapshot: {
            roleTemplateKeys: item.roleTemplateKeys.sort(),
            accessScopeType: item.accessScopeType,
            distributorOrganizationIds:
              item.distributorOrganizationIds.sort(),
            validFrom: item.validFrom.toISOString(),
            validUntil: item.validUntil?.toISOString() ?? null,
          },
        }))
      );
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.organizationId,
        targetType: 'access_review',
        targetId: reviewId,
        action: 'access_review.opened',
        requestId: input.requestId,
        afterMetadata: {
          itemCount: grouped.size,
          dueAt: input.dueAt.toISOString(),
        },
      });
      const response = { reviewId, status: 'open' as const };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 201,
        responseEnvelope: response,
        resourceType: 'access_review',
        resourceId: reviewId,
      });
      return response;
    }
  );
}

export async function loadAccessReviews(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    organizationType: OrganizationType;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: `${input.organizationType}.members.read`,
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      if (context.selectedOrganization.type !== input.organizationType) {
        throw new AccessReviewInvariantError('Organization type does not match');
      }
      const reviews = await transaction
        .select()
        .from(accessReviews)
        .where(eq(accessReviews.organizationId, input.organizationId))
        .orderBy(desc(accessReviews.openedAt))
        .limit(20);
      const reviewIds = reviews.map(({ id }) => id);
      const items =
        reviewIds.length === 0
          ? []
          : await transaction
              .select({
                id: accessReviewItems.id,
                reviewId: accessReviewItems.reviewId,
                membershipId: accessReviewItems.membershipId,
                subjectUserId: accessReviewItems.subjectUserId,
                subjectName: users.name,
                subjectEmail: users.email,
                snapshot: accessReviewItems.snapshot,
                decision: accessReviewItems.decision,
                decisionReason: accessReviewItems.decisionReason,
                decidedAt: accessReviewItems.decidedAt,
              })
              .from(accessReviewItems)
              .innerJoin(users, eq(users.id, accessReviewItems.subjectUserId))
              .where(inArray(accessReviewItems.reviewId, reviewIds))
              .orderBy(asc(users.email));
      const now = new Date();
      return reviews.map((review) => ({
        id: review.id,
        status: review.status,
        periodStartedAt: review.periodStartedAt.toISOString(),
        openedAt: review.openedAt.toISOString(),
        dueAt: review.dueAt.toISOString(),
        completedAt: review.completedAt?.toISOString() ?? null,
        escalation: accessReviewEscalationState({
          status: review.status,
          dueAt: review.dueAt,
          now,
        }),
        summary: review.summary,
        items: items
          .filter(({ reviewId }) => reviewId === review.id)
          .map((item) => ({
            ...item,
            decidedAt: item.decidedAt?.toISOString() ?? null,
          })),
      }));
    }
  );
}

export async function decideAccessReviewItem(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    organizationType: OrganizationType;
    reviewId: string;
    itemId: string;
    decision: Exclude<AccessReviewDecision, 'pending'>;
    reason?: string | null;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const reason = input.reason?.trim() || null;
  if (input.decision !== 'retain' && (!reason || reason.length > 1000)) {
    throw new AccessReviewInvariantError(
      'A bounded reason is required for an access change'
    );
  }
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: `${input.organizationType}.members.manage`,
      requestId: input.requestId,
    },
    async ({ transaction, context, decision: authorization }) => {
      if (context.selectedOrganization.type !== input.organizationType) {
        throw new AccessReviewInvariantError('Organization type does not match');
      }
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.organizationId,
        operation: 'access_review.item.decide',
        key: input.idempotencyKey,
        request: {
          reviewId: input.reviewId,
          itemId: input.itemId,
          decision: input.decision,
          reason,
        },
        expiresAt: new Date(Date.now() + DAY_MS),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new AccessReviewInvariantError('Review decision is incomplete');
        }
        return {
          reviewId: input.reviewId,
          itemId: input.itemId,
          decision: input.decision,
        };
      }

      const rows = await transaction
        .select({
          itemId: accessReviewItems.id,
          membershipId: accessReviewItems.membershipId,
          currentDecision: accessReviewItems.decision,
          reviewStatus: accessReviews.status,
        })
        .from(accessReviewItems)
        .innerJoin(
          accessReviews,
          eq(accessReviews.id, accessReviewItems.reviewId)
        )
        .where(
          and(
            eq(accessReviewItems.id, input.itemId),
            eq(accessReviewItems.reviewId, input.reviewId),
            eq(accessReviews.organizationId, input.organizationId)
          )
        )
        .limit(1)
        .for('update');
      const item = rows[0];
      if (!item || item.reviewStatus !== 'open') {
        throw new AccessReviewInvariantError('Access review item is not open');
      }
      if (item.currentDecision !== 'pending') {
        throw new AccessReviewInvariantError(
          'Access review item was already decided'
        );
      }
      const decidedAt = new Date();
      await transaction
        .update(accessReviewItems)
        .set({
          decision: input.decision,
          decisionReason: reason,
          decidedAt,
          decidedByUserId: input.userId,
        })
        .where(eq(accessReviewItems.id, input.itemId));

      const decisions = await transaction
        .select({ decision: accessReviewItems.decision })
        .from(accessReviewItems)
        .where(eq(accessReviewItems.reviewId, input.reviewId));
      const values = decisions.map(({ decision }) => decision);
      const completed = canCompleteAccessReview(values);
      if (completed) {
        const summary = Object.fromEntries(
          ['retain', 'revoke_requested', 'change_requested'].map((value) => [
            value,
            values.filter((decision) => decision === value).length,
          ])
        );
        await transaction
          .update(accessReviews)
          .set({
            status: 'completed',
            completedAt: decidedAt,
            completedByUserId: input.userId,
            summary,
            updatedAt: decidedAt,
            updatedByUserId: input.userId,
          })
          .where(eq(accessReviews.id, input.reviewId));
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, authorization),
        selectedOrganizationId: input.organizationId,
        targetType: 'access_review_item',
        targetId: input.itemId,
        action: 'access_review.item_decided',
        requestId: input.requestId,
        beforeMetadata: { decision: item.currentDecision },
        afterMetadata: {
          decision: input.decision,
          membershipId: item.membershipId,
          reviewCompleted: completed,
        },
      });
      const response = {
        reviewId: input.reviewId,
        itemId: input.itemId,
        decision: input.decision,
        reviewCompleted: completed,
      };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'access_review_item',
        resourceId: input.itemId,
      });
      return response;
    }
  );
}
