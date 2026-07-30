import { and, eq, gt, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import { appendAuditEvent } from '@/modules/governance-audit';
import { authorizePlatformPermission, withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import {
  membershipRoles,
  organizationMemberships,
  roleTemplates,
} from '@/modules/identity-access/infrastructure/db/schema';
import {
  organizationRelationships,
  organizations,
  distributorTransfers,
} from '@/modules/organizations/infrastructure/db/schema';
import { effectiveEntitlements } from '@/modules/program-config/infrastructure/db/schema';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import {
  MCardsIntegrationInvariantError,
  type DistributorLaunchState,
  type ReadinessStatus,
} from '../domain/integration';
import {
  distributorLaunchEvents,
  distributorLaunches,
  externalConnections,
  externalMappings,
  launchReadinessChecks,
  mCardsMappingSets,
  providerWorkItems,
} from '../infrastructure/db/schema';

type ReadinessCheck = {
  key: string;
  passed: boolean;
  details: Record<string, unknown>;
};

async function setDistributorPlatformContext(
  transaction: DatabaseTransaction,
  distributorOrganizationId: string
) {
  await transaction.execute(sql`
    select set_config(
      'app.selected_organization_id',
      ${distributorOrganizationId},
      true
    )
  `);
}

async function evaluateReadinessInTransaction(
  transaction: DatabaseTransaction,
  input: {
    userId: string;
    distributorOrganizationId: string;
    mappingSetId: string;
  }
) {
  const now = new Date();
  const validationFreshAfter = new Date(now.getTime() - 15 * 60 * 1000);
  const [
    organizationRows,
    governanceRows,
    ownerRows,
    mappingRows,
    resourceRows,
    transferRows,
    pendingEntitlementRows,
    openProviderWorkRows,
  ] =
    await Promise.all([
      transaction
        .select({ type: organizations.type, status: organizations.status })
        .from(organizations)
        .where(eq(organizations.id, input.distributorOrganizationId))
        .limit(1),
      transaction
        .select({ id: organizationRelationships.id })
        .from(organizationRelationships)
        .where(
          and(
            eq(
              organizationRelationships.childOrganizationId,
              input.distributorOrganizationId
            ),
            eq(organizationRelationships.type, 'governs'),
            eq(organizationRelationships.status, 'active'),
            lte(organizationRelationships.validFrom, now),
            or(
              isNull(organizationRelationships.validUntil),
              gt(organizationRelationships.validUntil, now)
            )
          )
        ),
      transaction
        .select({ membershipId: organizationMemberships.id })
        .from(organizationMemberships)
        .innerJoin(
          membershipRoles,
          eq(membershipRoles.membershipId, organizationMemberships.id)
        )
        .innerJoin(
          roleTemplates,
          eq(roleTemplates.id, membershipRoles.roleTemplateId)
        )
        .where(
          and(
            eq(
              organizationMemberships.organizationId,
              input.distributorOrganizationId
            ),
            eq(organizationMemberships.status, 'active'),
            lte(organizationMemberships.validFrom, now),
            or(
              isNull(organizationMemberships.validUntil),
              gt(organizationMemberships.validUntil, now)
            ),
            eq(roleTemplates.scopeType, 'distributor'),
            eq(roleTemplates.key, 'distributor_owner'),
            isNull(roleTemplates.archivedAt)
          )
        )
        .limit(2),
      transaction
        .select({
          id: mCardsMappingSets.id,
          status: mCardsMappingSets.status,
          associationConfirmed: mCardsMappingSets.associationConfirmed,
          lastValidatedAt: mCardsMappingSets.lastValidatedAt,
          connectionId: mCardsMappingSets.connectionId,
          connectionStatus: externalConnections.status,
          healthStatus: externalConnections.healthStatus,
        })
        .from(mCardsMappingSets)
        .innerJoin(
          externalConnections,
          eq(externalConnections.id, mCardsMappingSets.connectionId)
        )
        .where(
          and(
            eq(mCardsMappingSets.id, input.mappingSetId),
            eq(
              mCardsMappingSets.distributorOrganizationId,
              input.distributorOrganizationId
            )
          )
        )
        .limit(1),
      transaction
        .select({
          resourceType: externalMappings.resourceType,
          isPrimary: externalMappings.isPrimary,
        })
        .from(externalMappings)
        .where(eq(externalMappings.mappingSetId, input.mappingSetId)),
      transaction
        .select({ id: distributorTransfers.id })
        .from(distributorTransfers)
        .where(
          and(
            eq(
              distributorTransfers.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            eq(distributorTransfers.providerWritesBlocked, true)
          )
        )
        .limit(1),
      transaction
        .select({ featureKey: effectiveEntitlements.featureKey })
        .from(effectiveEntitlements)
        .where(
          and(
            eq(
              effectiveEntitlements.subjectOrganizationId,
              input.distributorOrganizationId
            ),
            eq(effectiveEntitlements.status, 'pending_review')
          )
        )
        .limit(1),
      transaction
        .select({ id: providerWorkItems.id })
        .from(providerWorkItems)
        .where(
          and(
            eq(
              providerWorkItems.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            inArray(providerWorkItems.status, [
              'requested',
              'in_progress',
              'blocked',
            ])
          )
        )
        .limit(1),
    ]);

  const organization = organizationRows[0];
  const mapping = mappingRows[0];
  const distributorMappings = resourceRows.filter(
    ({ resourceType }) => resourceType === 'distributor'
  );
  const cardMappings = resourceRows.filter(
    ({ resourceType }) => resourceType === 'distributor_card'
  );
  const primaryCards = cardMappings.filter(({ isPrimary }) => isPrimary);
  const checks: ReadinessCheck[] = [
    {
      key: 'organization_active',
      passed: organization?.type === 'distributor' && organization.status === 'active',
      details: { status: organization?.status ?? 'missing' },
    },
    {
      key: 'single_governing_partner',
      passed: governanceRows.length === 1,
      details: { activeRelationshipCount: governanceRows.length },
    },
    {
      key: 'active_distributor_owner',
      passed: ownerRows.length === 1,
      details: { activeOwnerCount: ownerRows.length },
    },
    {
      key: 'mapping_association_confirmed',
      passed: mapping?.associationConfirmed === true,
      details: { confirmed: mapping?.associationConfirmed ?? false },
    },
    {
      key: 'mapping_validation_current',
      passed:
        Boolean(mapping && ['valid', 'active'].includes(mapping.status)) &&
        Boolean(
          mapping.lastValidatedAt && mapping.lastValidatedAt >= validationFreshAfter
        ),
      details: {
        status: mapping?.status ?? 'missing',
        freshnessWindowMinutes: 15,
      },
    },
    {
      key: 'connection_active',
      passed: mapping?.connectionStatus === 'active',
      details: { status: mapping?.connectionStatus ?? 'missing' },
    },
    {
      key: 'connection_healthy',
      passed: mapping?.healthStatus === 'healthy',
      details: { status: mapping?.healthStatus ?? 'missing' },
    },
    {
      key: 'mapped_distributor',
      passed: distributorMappings.length === 1,
      details: { mappingCount: distributorMappings.length },
    },
    {
      key: 'mapped_primary_card',
      passed: cardMappings.length > 0 && primaryCards.length === 1,
      details: {
        cardCount: cardMappings.length,
        primaryCardCount: primaryCards.length,
      },
    },
    {
      key: 'transfer_reconciliation_clear',
      passed: transferRows.length === 0,
      details: { blockedTransferCount: transferRows.length },
    },
    {
      key: 'entitlement_review_clear',
      passed: pendingEntitlementRows.length === 0,
      details: {
        pendingEntitlementCount: pendingEntitlementRows.length,
      },
    },
    {
      key: 'provider_work_complete',
      passed: openProviderWorkRows.length === 0,
      details: { openBlockingWorkCount: openProviderWorkRows.length },
    },
  ];
  return { checks, ready: checks.every(({ passed }) => passed), mapping };
}

async function persistReadiness(
  transaction: DatabaseTransaction,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
    checks: ReadinessCheck[];
    ready: boolean;
  }
) {
  const runId = crypto.randomUUID();
  const checkedAt = new Date();
  await transaction.insert(launchReadinessChecks).values(
    input.checks.map((check) => ({
      runId,
      distributorOrganizationId: input.distributorOrganizationId,
      checkKey: check.key,
      status: check.passed ? ('passed' as const) : ('failed' as const),
      blocking: true,
      safeDetails: check.details,
      checkedAt,
      checkedByUserId: input.userId,
    }))
  );
  const previousRows = await transaction
    .select({
      state: distributorLaunches.state,
      readinessStatus: distributorLaunches.readinessStatus,
    })
    .from(distributorLaunches)
    .where(
      eq(distributorLaunches.distributorOrganizationId, input.distributorOrganizationId)
    )
    .limit(1)
    .for('update');
  const previousState = previousRows[0]?.state ?? 'mapping_required';
  const operationalState = previousState === 'live' || previousState === 'suspended';
  const nextState: DistributorLaunchState = operationalState
    ? previousState
    : input.ready
      ? 'ready'
      : 'mapping_error';
  const projectedReadiness: ReadinessStatus = operationalState
    ? previousRows[0]?.readinessStatus ?? 'unknown'
    : input.ready
      ? 'ready'
      : 'blocked';
  await transaction
    .insert(distributorLaunches)
    .values({
      distributorOrganizationId: input.distributorOrganizationId,
      state: nextState,
      readinessStatus: projectedReadiness,
      readinessVersion: 1,
      readinessRunId: runId,
      readinessCheckedAt: checkedAt,
      readinessCheckedByUserId: input.userId,
      createdByUserId: input.userId,
      updatedByUserId: input.userId,
    })
    .onConflictDoUpdate({
      target: distributorLaunches.distributorOrganizationId,
      set: {
        state: nextState,
        readinessStatus: projectedReadiness,
        readinessVersion: sql`${distributorLaunches.readinessVersion} + 1`,
        readinessRunId: runId,
        readinessCheckedAt: checkedAt,
        readinessCheckedByUserId: input.userId,
        updatedAt: checkedAt,
        updatedByUserId: input.userId,
      },
    });
  if (previousState !== nextState) {
    await transaction.insert(distributorLaunchEvents).values({
      distributorOrganizationId: input.distributorOrganizationId,
      fromState: previousState,
      toState: nextState,
      actorUserId: input.userId,
      requestId: input.requestId,
      metadata: { readinessRunId: runId },
    });
  }
  return { runId, previousState, nextState };
}

export async function evaluateDistributorLaunchReadiness(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    mappingSetId: string;
    requestId: string;
  }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.distributors.launch',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await authorizePlatformPermission(transaction, {
        userId: input.userId,
        permissionKey: 'platform.integrations.read',
        requestId: input.requestId,
      });
      await setDistributorPlatformContext(
        transaction,
        input.distributorOrganizationId
      );
      const readiness = await evaluateReadinessInTransaction(transaction, input);
      const persisted = await persistReadiness(transaction, {
        ...input,
        ...readiness,
      });
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        selectedOrganizationId: input.distributorOrganizationId,
        accessPath: decision.path,
        targetType: 'distributor_launch',
        targetId: input.distributorOrganizationId,
        action: 'distributor.launch.readiness_evaluated',
        requestId: input.requestId,
        afterMetadata: {
          mappingSetId: input.mappingSetId,
          readinessRunId: persisted.runId,
          ready: readiness.ready,
          failedChecks: readiness.checks
            .filter(({ passed }) => !passed)
            .map(({ key }) => key),
        },
      });
      return {
        distributorOrganizationId: input.distributorOrganizationId,
        mappingSetId: input.mappingSetId,
        readinessRunId: persisted.runId,
        ready: readiness.ready,
        state: persisted.nextState,
        checks: readiness.checks,
      };
    }
  );
}

export async function goLiveDistributor(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    mappingSetId: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.distributors.launch',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await authorizePlatformPermission(transaction, {
        userId: input.userId,
        permissionKey: 'platform.integrations.manage',
        requestId: input.requestId,
      });
      await setDistributorPlatformContext(
        transaction,
        input.distributorOrganizationId
      );
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.distributorOrganizationId,
        operation: 'distributor.launch.go_live',
        key: input.idempotencyKey,
        request: { mappingSetId: input.mappingSetId },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new MCardsIntegrationInvariantError('Go-live request is incomplete');
        }
        return {
          distributorOrganizationId: input.distributorOrganizationId,
          mappingSetId: input.mappingSetId,
          state: 'live' as const,
        };
      }
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${input.distributorOrganizationId}, 0))`
      );
      const readiness = await evaluateReadinessInTransaction(transaction, input);
      const persisted = await persistReadiness(transaction, {
        ...input,
        ...readiness,
      });
      if (!readiness.ready || !readiness.mapping) {
        throw new MCardsIntegrationInvariantError(
          `Distributor is not ready: ${readiness.checks
            .filter(({ passed }) => !passed)
            .map(({ key }) => key)
            .join(', ')}`
        );
      }
      const activatedAt = new Date();
      await transaction
        .update(mCardsMappingSets)
        .set({
          status: 'retired',
          retiredAt: activatedAt,
          retiredByUserId: input.userId,
          updatedAt: activatedAt,
          updatedByUserId: input.userId,
        })
        .where(
          and(
            eq(
              mCardsMappingSets.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            eq(mCardsMappingSets.connectionId, readiness.mapping.connectionId),
            ne(mCardsMappingSets.id, input.mappingSetId),
            or(
              eq(mCardsMappingSets.status, 'active'),
              eq(mCardsMappingSets.status, 'degraded')
            )
          )
        );
      await transaction
        .update(mCardsMappingSets)
        .set({
          status: 'active',
          activatedAt,
          activatedByUserId: input.userId,
          retiredAt: null,
          retiredByUserId: null,
          updatedAt: activatedAt,
          updatedByUserId: input.userId,
        })
        .where(eq(mCardsMappingSets.id, input.mappingSetId));
      await transaction
        .update(distributorLaunches)
        .set({
          state: 'live',
          activeMappingSetId: input.mappingSetId,
          readinessStatus: 'ready',
          liveAt: activatedAt,
          liveByUserId: input.userId,
          suspendedAt: null,
          suspendedByUserId: null,
          suspendedFromState: null,
          suspensionSource: null,
          updatedAt: activatedAt,
          updatedByUserId: input.userId,
        })
        .where(
          eq(
            distributorLaunches.distributorOrganizationId,
            input.distributorOrganizationId
          )
        );
      if (persisted.nextState !== 'live') {
        await transaction.insert(distributorLaunchEvents).values({
          distributorOrganizationId: input.distributorOrganizationId,
          fromState: persisted.nextState,
          toState: 'live',
          actorUserId: input.userId,
          requestId: input.requestId,
          metadata: {
            mappingSetId: input.mappingSetId,
            readinessRunId: persisted.runId,
          },
        });
      }
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        selectedOrganizationId: input.distributorOrganizationId,
        accessPath: decision.path,
        targetType: 'distributor_launch',
        targetId: input.distributorOrganizationId,
        action: 'distributor.launch.went_live',
        requestId: input.requestId,
        afterMetadata: {
          mappingSetId: input.mappingSetId,
          readinessRunId: persisted.runId,
        },
      });
      const response = {
        distributorOrganizationId: input.distributorOrganizationId,
        mappingSetId: input.mappingSetId,
        state: 'live' as const,
      };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'distributor_launch',
        resourceId: input.distributorOrganizationId,
      });
      return response;
    }
  );
}
