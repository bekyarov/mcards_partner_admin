import { desc, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { auditEvents } from '@/modules/governance-audit/infrastructure/db/schema';
import { accessReviews } from '@/modules/identity-access/infrastructure/db/schema';
import { invitations } from '@/modules/identity-access/infrastructure/db/invitation-schema';
import {
  externalConnections,
  mCardsMappingSets,
  distributorLaunches,
} from '@/modules/integrations-mcards/infrastructure/db/schema';
import { distributorTransfers } from '@/modules/organizations/infrastructure/db/schema';
import {
  hasPlatformPermission,
  withAuthorizedPlatformRequest,
} from '@/modules/identity-access';
import { outboxJobs } from '@/platform/jobs/infrastructure/db/schema';

type StatusCount = { status: string; count: number };

async function statusCounts(
  query: PromiseLike<readonly { status: string; count: unknown }[]>
): Promise<StatusCount[]> {
  return (await query).map((row) => ({
    status: row.status,
    count: Number(row.count),
  }));
}

export async function loadAmberOperationsDashboard(
  database: Database,
  input: { userId: string; requestId: string }
) {
  const canManageJobs = await hasPlatformPermission(database, {
    userId: input.userId,
    permissionKey: 'platform.jobs.manage',
  });
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.audit.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const [
        connections,
        mappings,
        launches,
        reviews,
        invitationCounts,
        transfers,
        audits,
        jobs,
      ] = await Promise.all([
        statusCounts(
          transaction
            .select({
              status: externalConnections.healthStatus,
              count: sql<number>`count(*)`,
            })
            .from(externalConnections)
            .groupBy(externalConnections.healthStatus)
        ),
        statusCounts(
          transaction
            .select({
              status: mCardsMappingSets.status,
              count: sql<number>`count(*)`,
            })
            .from(mCardsMappingSets)
            .groupBy(mCardsMappingSets.status)
        ),
        statusCounts(
          transaction
            .select({
              status: distributorLaunches.state,
              count: sql<number>`count(*)`,
            })
            .from(distributorLaunches)
            .groupBy(distributorLaunches.state)
        ),
        statusCounts(
          transaction
            .select({
              status: accessReviews.status,
              count: sql<number>`count(*)`,
            })
            .from(accessReviews)
            .groupBy(accessReviews.status)
        ),
        statusCounts(
          transaction
            .select({
              status: invitations.status,
              count: sql<number>`count(*)`,
            })
            .from(invitations)
            .groupBy(invitations.status)
        ),
        statusCounts(
          transaction
            .select({
              status: distributorTransfers.status,
              count: sql<number>`count(*)`,
            })
            .from(distributorTransfers)
            .groupBy(distributorTransfers.status)
        ),
        transaction
          .select({
            id: auditEvents.id,
            actorType: auditEvents.actorType,
            action: auditEvents.action,
            targetType: auditEvents.targetType,
            targetId: auditEvents.targetId,
            requestId: auditEvents.requestId,
            occurredAt: auditEvents.occurredAt,
          })
          .from(auditEvents)
          .orderBy(desc(auditEvents.occurredAt))
          .limit(25),
        canManageJobs
          ? statusCounts(
              transaction
                .select({
                  status: outboxJobs.status,
                  count: sql<number>`count(*)`,
                })
                .from(outboxJobs)
                .groupBy(outboxJobs.status)
            )
          : Promise.resolve([]),
      ]);
      return {
        canManageJobs,
        counts: {
          connections,
          mappings,
          launches,
          accessReviews: reviews,
          invitations: invitationCounts,
          transfers,
          jobs,
        },
        recentAudit: audits.map((audit) => ({
          ...audit,
          occurredAt: audit.occurredAt.toISOString(),
        })),
      };
    }
  );
}
