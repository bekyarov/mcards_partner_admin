import { and, eq, inArray, sql } from 'drizzle-orm';
import type { DatabaseTransaction } from '@/lib/db';
import {
  distributorLaunches,
  mCardsMappingSets,
} from '@/modules/integrations-mcards/infrastructure/db/schema';
import {
  reconcileEntitlementsForTransfer,
} from '@/modules/program-config/application/entitlements';
import { outboxJobs } from '@/platform/jobs/infrastructure/db/schema';
import type { TransferReconciliationComponent } from '../domain/organization';
import {
  distributorTransfers,
  transferReconciliationItems,
} from '../infrastructure/db/schema';

type ReconciliationResult = {
  component: TransferReconciliationComponent;
  status: 'resolved' | 'action_required';
  blocksProviderWrites: boolean;
  details: Record<string, unknown>;
};

export async function reconcileTransferOwnedState(
  transaction: DatabaseTransaction,
  input: {
    transferId: string;
    distributorOrganizationId: string;
    sourcePartnerOrganizationId: string;
    targetPartnerOrganizationId: string;
    effectiveAt: Date;
    actorUserId: string | null;
  }
) {
  const entitlement = await reconcileEntitlementsForTransfer(
    transaction,
    input
  );
  const mappingRows = await transaction
    .select({ id: mCardsMappingSets.id, status: mCardsMappingSets.status })
    .from(mCardsMappingSets)
    .where(
      and(
        eq(
          mCardsMappingSets.distributorOrganizationId,
          input.distributorOrganizationId
        ),
        inArray(mCardsMappingSets.status, [
          'validating',
          'valid',
          'active',
          'degraded',
        ])
      )
    );
  if (mappingRows.length > 0) {
    await transaction
      .update(mCardsMappingSets)
      .set({
        status: 'degraded',
        validationSummary: {
          reason: 'governance_transfer_revalidation_required',
          transferId: input.transferId,
        },
        updatedAt: input.effectiveAt,
        updatedByUserId: input.actorUserId,
      })
      .where(
        and(
          inArray(mCardsMappingSets.id, mappingRows.map(({ id }) => id)),
          inArray(mCardsMappingSets.status, ['active', 'degraded'])
        )
      );
  }

  const launchRows = await transaction
    .select({
      state: distributorLaunches.state,
      activeMappingSetId: distributorLaunches.activeMappingSetId,
    })
    .from(distributorLaunches)
    .where(
      eq(
        distributorLaunches.distributorOrganizationId,
        input.distributorOrganizationId
      )
    )
    .limit(1);
  const launch = launchRows[0];
  const launchRequiresReview =
    launch !== undefined
    && ['ready', 'live', 'validating'].includes(launch.state);
  if (launchRequiresReview) {
    await transaction
      .update(distributorLaunches)
      .set({
        state: 'mapping_required',
        readinessStatus: 'unknown',
        readinessRunId: null,
        readinessCheckedAt: null,
        readinessCheckedByUserId: null,
        updatedAt: input.effectiveAt,
        updatedByUserId: input.actorUserId,
      })
      .where(
        eq(
          distributorLaunches.distributorOrganizationId,
          input.distributorOrganizationId
        )
      );
  }

  const providerJobs = await transaction
    .select({ id: outboxJobs.id, type: outboxJobs.type })
    .from(outboxJobs)
    .where(
      and(
        eq(outboxJobs.organizationId, input.distributorOrganizationId),
        inArray(outboxJobs.status, ['pending', 'processing']),
        sql`(${outboxJobs.type} like 'mcards.%' or ${outboxJobs.type} like 'integration.%')`
      )
    );

  const results: ReconciliationResult[] = [
    {
      component: 'entitlements',
      status:
        entitlement.requiresReview > 0 ? 'action_required' : 'resolved',
      blocksProviderWrites: entitlement.requiresReview > 0,
      details: entitlement,
    },
    {
      component: 'mappings',
      status: mappingRows.length > 0 ? 'action_required' : 'resolved',
      blocksProviderWrites: mappingRows.length > 0,
      details: {
        mappingSetIds: mappingRows.map(({ id }) => id),
        treatment:
          mappingRows.length > 0
            ? 'degraded_until_revalidated'
            : 'not_connected',
      },
    },
    {
      component: 'marketer_relationships',
      status: 'resolved',
      blocksProviderWrites: false,
      details: { treatment: 'not_connected_in_current_release' },
    },
    {
      component: 'webhooks',
      status: 'resolved',
      blocksProviderWrites: false,
      details: { treatment: 'not_connected_in_current_release' },
    },
    {
      component: 'provider_credentials',
      status: mappingRows.length > 0 ? 'action_required' : 'resolved',
      blocksProviderWrites: mappingRows.length > 0,
      details: {
        treatment:
          mappingRows.length > 0
            ? 'connection_scope_must_be_reconfirmed'
            : 'not_connected',
      },
    },
    {
      component: 'published_configuration',
      status: 'resolved',
      blocksProviderWrites: false,
      details: {
        treatment: 'distributor_owned_identity_preserved',
      },
    },
    {
      component: 'jobs',
      status: providerJobs.length > 0 ? 'action_required' : 'resolved',
      blocksProviderWrites: providerJobs.length > 0,
      details: {
        pendingProviderJobIds: providerJobs.map(({ id }) => id),
        pendingProviderJobTypes: [
          ...new Set(providerJobs.map(({ type }) => type)),
        ],
      },
    },
    {
      component: 'launch_state',
      status: launchRequiresReview ? 'action_required' : 'resolved',
      blocksProviderWrites: launchRequiresReview,
      details: {
        previousState: launch?.state ?? null,
        treatment: launchRequiresReview
          ? 'mapping_and_readiness_revalidation_required'
          : 'no_live_launch_to_reconcile',
      },
    },
  ];
  await transaction.insert(transferReconciliationItems).values(
    results.map((result) => ({
      transferId: input.transferId,
      ...result,
      attemptCount: 1,
      checkedAt: input.effectiveAt,
      resolvedAt:
        result.status === 'resolved' ? input.effectiveAt : null,
    }))
  );
  const blocked = results.some(
    ({ status, blocksProviderWrites }) =>
      status !== 'resolved' && blocksProviderWrites
  );
  await transaction
    .update(distributorTransfers)
    .set({
      reconciliationStatus: blocked ? 'action_required' : 'resolved',
      providerWritesBlocked: blocked,
      reconciledAt: blocked ? null : input.effectiveAt,
      updatedAt: input.effectiveAt,
      updatedByUserId: input.actorUserId,
    })
    .where(eq(distributorTransfers.id, input.transferId));
  return { results, providerWritesBlocked: blocked };
}
