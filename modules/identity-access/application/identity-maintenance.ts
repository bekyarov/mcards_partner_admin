import { and, asc, eq, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  jobAttempts,
  outboxJobs,
} from '@/platform/jobs/infrastructure/db/schema';
import { invitations } from '../infrastructure/db/invitation-schema';

/**
 * Bounded maintenance driven by invitation-delivery aggregates. The worker
 * sets one narrow RLS context per invitation and never needs tenant-wide
 * invitation visibility.
 */
export async function runInvitationMaintenance(
  database: Database,
  input: { limit?: number } = {}
) {
  const limit = Math.max(1, Math.min(input.limit ?? 100, 500));
  const candidates = await database
    .select({
      invitationId: outboxJobs.aggregateId,
      status: outboxJobs.status,
    })
    .from(outboxJobs)
    .where(
      and(
        eq(outboxJobs.type, 'identity.invitation.deliver'),
        eq(outboxJobs.aggregateType, 'invitation'),
        inArray(outboxJobs.status, [
          'pending',
          'processing',
          'dead_letter',
        ])
      )
    )
    .orderBy(asc(outboxJobs.createdAt))
    .limit(limit);
  const invitationIds = [
    ...new Set(candidates.map(({ invitationId }) => invitationId)),
  ];
  let expired = 0;
  for (const invitationId of invitationIds) {
    expired += await database.transaction(async (transaction) => {
      await transaction.execute(sql`
        select set_config('app.worker_invitation_id', ${invitationId}, true)
      `);
      const expiredAt = new Date();
      const updated = await transaction
        .update(invitations)
        .set({
          status: 'expired',
          expiredAt,
          updatedAt: expiredAt,
        })
        .where(
          and(
            eq(invitations.id, invitationId),
            eq(invitations.status, 'pending'),
            lte(invitations.expiresAt, sql`current_timestamp`)
          )
        )
        .returning({ id: invitations.id });
      if (!updated[0]) return 0;
      const processingJobs = await transaction
        .select({ id: outboxJobs.id })
        .from(outboxJobs)
        .where(
          and(
            eq(outboxJobs.type, 'identity.invitation.deliver'),
            eq(outboxJobs.aggregateId, invitationId),
            eq(outboxJobs.status, 'processing')
          )
        );
      if (processingJobs.length > 0) {
        await transaction
          .update(jobAttempts)
          .set({
            completedAt: expiredAt,
            outcome: 'cancelled',
            errorCode: 'invitation_expired',
          })
          .where(
            and(
              inArray(
                jobAttempts.jobId,
                processingJobs.map(({ id }) => id)
              ),
              isNull(jobAttempts.completedAt)
            )
          );
      }
      await transaction
        .update(outboxJobs)
        .set({
          status: 'cancelled',
          completedAt: expiredAt,
          leaseOwner: null,
          leaseExpiresAt: null,
          updatedAt: expiredAt,
          lastErrorCode: 'invitation_expired',
          lastErrorDetail: null,
        })
        .where(
          and(
            eq(outboxJobs.type, 'identity.invitation.deliver'),
            eq(outboxJobs.aggregateId, invitationId),
            or(
              eq(outboxJobs.status, 'pending'),
              eq(outboxJobs.status, 'processing'),
              eq(outboxJobs.status, 'dead_letter')
            )
          )
        );
      return 1;
    });
  }
  return {
    inspected: invitationIds.length,
    expired,
    failedDeliveryCount: candidates.filter(
      ({ status }) => status === 'dead_letter'
    ).length,
  };
}
