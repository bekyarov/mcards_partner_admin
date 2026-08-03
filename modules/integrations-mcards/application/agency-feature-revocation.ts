import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import {
  agencyFeatureProviderProjections,
  featureCatalog,
} from '@/modules/program-config/infrastructure/db/schema';
import type { OutboxJobHandler } from '@/platform/jobs';
import type { MCardsProviderPorts } from '../infrastructure/http/provider-ports';
import { loadAgencyDistributionDiagnostics } from './distribution-diagnostics';
import { reconcileDistributorFeatureBundle } from './distributor-feature-bundle-commands';
import { requestMarketerAssignmentIntent } from './gated-provider-intents';

const payloadSchema = z.object({
  actorUserId: z.uuid(),
  partnerOrganizationId: z.uuid(),
  distributorOrganizationId: z.uuid(),
  changedFeatureKeys: z.array(z.string().min(1).max(120)).min(1),
  revisions: z.record(z.string(), z.number().int().positive()),
});

type Dependencies = {
  ports?: MCardsProviderPorts;
  flagEnabled?: () => boolean;
};

type RevocationProjection = Awaited<
  ReturnType<typeof loadCurrentRevocations>
>[number];

/**
 * Continues the safe removal sequence created by an Agency deny:
 * card cleanup first, then an immutable Marketer assignment-removal intent.
 * Platform review and the operation-specific command gate remain mandatory for
 * provider assignment deletion. Admin syndications are retained by default
 * because they may serve other downstream consumers.
 */
export function createAgencyFeaturePolicyChangedHandler(
  database: Database,
  dependencies: Dependencies = {}
): OutboxJobHandler {
  return async (job) => {
    const payload = payloadSchema.parse(job.payload);
    if (
      job.schemaVersion !== 1
      || job.aggregateId !== payload.distributorOrganizationId
    ) {
      throw new Error('Unsupported Agency feature policy payload');
    }
    let revocations = await loadCurrentRevocations(database, payload, job.id);
    if (revocations.length === 0) return { outcome: 'succeeded' };

    const reconciliation = await reconcileDistributorFeatureBundle(
      database,
      {
        userId: payload.actorUserId,
        distributorOrganizationId: payload.distributorOrganizationId,
        idempotencyKey: job.id,
        requestId: `${job.id}:card-cleanup`,
      },
      {
        ports: dependencies.ports,
        flagEnabled: dependencies.flagEnabled,
      }
    );
    if (reconciliation.status !== 'reconciled') {
      return {
        outcome: 'failed',
        errorCode: 'agency_feature_card_cleanup_action_required',
        errorDetail: reconciliation.reconciliationId,
        retryable: false,
      };
    }

    revocations = await loadCurrentRevocations(database, payload, job.id);
    const blocked: string[] = [];
    for (const projection of revocations) {
      if (projection.reconciliationStatus === 'reconciled') continue;
      if (projection.surface !== 'cardholder_app') {
        await markRevocationObservedComplete(
          database,
          payload,
          projection,
          job.id,
          []
        );
        continue;
      }
      if (
        !projection.connectionId
        || !projection.providerFeatureId
        || !projection.providerSyndicationId
        || !projection.providerDistributorId
      ) {
        await markRevocationBlocked(database, payload, projection, job.id, {
          code: 'provider_assignment_mapping_required',
          message:
            'Card cleanup completed, but the provider assignment chain is not mapped.',
        });
        blocked.push(projection.featureKey);
        continue;
      }

      const diagnostics = await loadAgencyDistributionDiagnostics(
        database,
        {
          userId: payload.actorUserId,
          partnerOrganizationId: payload.partnerOrganizationId,
          featureId: projection.providerFeatureId,
          syndicationId: projection.providerSyndicationId,
          assignmentId: projection.providerAssignmentId ?? undefined,
          requestId: `${job.id}:assignment-preflight:${projection.featureKey}`,
          page: 1,
          perPage: 100,
        },
        { ports: dependencies.ports }
      );
      const assignments =
        diagnostics.selectedFeature?.selectedSyndication?.assignments.filter(
          ({ distributor_uuid }) =>
            distributor_uuid.toLowerCase()
            === projection.providerDistributorId!.toLowerCase()
        ) ?? [];
      if (assignments.length === 0) {
        await markRevocationObservedComplete(
          database,
          payload,
          projection,
          job.id,
          diagnostics.evidence
        );
        continue;
      }
      if (assignments.length !== 1) {
        await markRevocationBlocked(database, payload, projection, job.id, {
          code: 'provider_assignment_ambiguous',
          message:
            'Multiple provider assignments match this Distributor and require operator review.',
        });
        blocked.push(projection.featureKey);
        continue;
      }
      const assignmentId =
        projection.providerAssignmentId ?? assignments[0]!.assignment_uuid;
      await requestMarketerAssignmentIntent(
        database,
        {
          userId: payload.actorUserId,
          partnerOrganizationId: payload.partnerOrganizationId,
          distributorOrganizationId: payload.distributorOrganizationId,
          connectionId: projection.connectionId,
          document: {
            featureId: projection.providerFeatureId,
            syndicationId: projection.providerSyndicationId,
            marketerId: diagnostics.mapping.marketerId,
            operation: { action: 'remove', assignmentId },
            selectedCardIds: [],
          },
          requestNote:
            'Automatic removal requested after Agency revocation and complete card cleanup read-back.',
          requestId: `${job.id}:assignment-intent:${projection.featureKey}`,
        },
        { ports: dependencies.ports }
      );
    }
    if (blocked.length > 0) {
      return {
        outcome: 'failed',
        errorCode: 'agency_feature_revocation_blocked',
        errorDetail: blocked.sort().join(','),
        retryable: false,
      };
    }
    return { outcome: 'succeeded' };
  };
}

async function loadCurrentRevocations(
  database: Database,
  input: z.infer<typeof payloadSchema>,
  requestId: string
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.actorUserId,
      selectedOrganizationId: input.partnerOrganizationId,
      permissionKey: 'partner.features.manage',
      requestId,
    },
    async ({ transaction }) => {
      const rows = await transaction
        .select({
          projection: agencyFeatureProviderProjections,
          surface: featureCatalog.surface,
        })
        .from(agencyFeatureProviderProjections)
        .innerJoin(
          featureCatalog,
          eq(featureCatalog.key, agencyFeatureProviderProjections.featureKey)
        )
        .where(
          and(
            eq(
              agencyFeatureProviderProjections.partnerOrganizationId,
              input.partnerOrganizationId
            ),
            eq(
              agencyFeatureProviderProjections.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            inArray(
              agencyFeatureProviderProjections.featureKey,
              input.changedFeatureKeys
            ),
            eq(agencyFeatureProviderProjections.desiredAllowed, false)
          )
        );
      return rows
        .map(({ projection, surface }) => ({ ...projection, surface }))
        .filter(
          (row) => input.revisions[row.featureKey] === row.desiredRevision
        );
    }
  );
}

async function markRevocationObservedComplete(
  database: Database,
  input: z.infer<typeof payloadSchema>,
  projection: RevocationProjection,
  requestId: string,
  evidence: readonly Record<string, unknown>[]
) {
  return updateRevocationProjection(database, input, projection, requestId, {
    reconciliationStatus: 'reconciled',
    expectedOperation: 'read_only_observation',
    providerAssignmentId: null,
    lastEvidence: {
      stage:
        projection.surface === 'cardholder_app'
          ? 'assignment_absence_verified'
          : 'card_cleanup_verified',
      adminSyndicationTreatment: 'retained_shared_by_default',
      evidence,
    },
    safeErrorCode: null,
    safeErrorMessage: null,
  });
}

async function markRevocationBlocked(
  database: Database,
  input: z.infer<typeof payloadSchema>,
  projection: RevocationProjection,
  requestId: string,
  error: { code: string; message: string }
) {
  return updateRevocationProjection(database, input, projection, requestId, {
    reconciliationStatus: 'blocked',
    expectedOperation: 'marketer_assignment_reconcile',
    lastEvidence: {
      stage: 'assignment_cleanup_blocked',
      adminSyndicationTreatment: 'retained_shared_by_default',
    },
    safeErrorCode: error.code,
    safeErrorMessage: error.message,
  });
}

async function updateRevocationProjection(
  database: Database,
  input: z.infer<typeof payloadSchema>,
  projection: RevocationProjection,
  requestId: string,
  values: Partial<typeof agencyFeatureProviderProjections.$inferInsert>
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.actorUserId,
      selectedOrganizationId: input.partnerOrganizationId,
      permissionKey: 'partner.features.manage',
      requestId,
    },
    async ({ transaction, decision }) => {
      const now = new Date();
      const [updated] = await transaction
        .update(agencyFeatureProviderProjections)
        .set({
          ...values,
          lastAttemptAt: now,
          updatedAt: now,
          updatedByUserId: input.actorUserId,
        })
        .where(
          and(
            eq(
              agencyFeatureProviderProjections.partnerOrganizationId,
              input.partnerOrganizationId
            ),
            eq(
              agencyFeatureProviderProjections.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            eq(
              agencyFeatureProviderProjections.featureKey,
              projection.featureKey
            ),
            eq(
              agencyFeatureProviderProjections.desiredRevision,
              projection.desiredRevision
            ),
            eq(agencyFeatureProviderProjections.desiredAllowed, false)
          )
        )
        .returning();
      if (!updated) return null;
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.actorUserId, decision),
        selectedOrganizationId: input.partnerOrganizationId,
        targetType: 'agency_feature_provider_projection',
        targetId: `${input.distributorOrganizationId}:${projection.featureKey}`,
        action: `agency.feature_revocation.${updated.reconciliationStatus}`,
        requestId,
        afterMetadata: {
          featureKey: projection.featureKey,
          desiredRevision: projection.desiredRevision,
          expectedOperation: updated.expectedOperation,
          reconciliationStatus: updated.reconciliationStatus,
          safeErrorCode: updated.safeErrorCode,
        },
      });
      return updated;
    }
  );
}
