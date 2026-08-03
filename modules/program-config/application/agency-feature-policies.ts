import { and, asc, desc, eq, gt, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import {
  organizationRelationships,
  organizations,
} from '@/modules/organizations/infrastructure/db/schema';
import {
  canonicalSha256,
  claimIdempotencyKey,
  completeIdempotencyKey,
} from '@/platform/idempotency';
import { enqueueOutboxJob } from '@/platform/jobs';
import type {
  AgencyFeaturePolicySource,
  FeatureSurface,
} from '../domain/feature-catalog';
import type { EntitlementTransferBehavior } from '../domain/entitlement';
import {
  agencyFeaturePolicies,
  agencyFeaturePolicyVersions,
  agencyFeatureProviderProjections,
  effectiveEntitlements,
  entitlementGrantEvents,
  entitlementGrants,
  featureCatalog,
} from '../infrastructure/db/schema';
import { recomputeEffectiveEntitlements } from './entitlements';

export class AgencyFeaturePolicyInvariantError extends Error {
  constructor(message = 'Agency feature policy is invalid') {
    super(message);
    this.name = 'AgencyFeaturePolicyInvariantError';
  }
}

export type ApplyAgencyFeaturePolicySetInput = {
  actorUserId: string;
  partnerOrganizationId: string;
  distributorOrganizationId: string;
  allowedFeatureKeys: readonly string[];
  surfaces: readonly FeatureSurface[];
  source: AgencyFeaturePolicySource;
  transferBehavior: EntitlementTransferBehavior;
  reason: string;
  expectedRevisions?: Readonly<Record<string, number>>;
  confirmedRevokedFeatureKeys?: readonly string[];
  now?: Date;
};

/**
 * Transactional primitive shared by provisioning and ongoing Agency edits.
 * The allow-set is complete for the requested surfaces: omitted keys receive
 * an explicit deny, while required catalog entries are always allowed.
 */
export async function applyAgencyFeaturePolicySet(
  transaction: DatabaseTransaction,
  input: ApplyAgencyFeaturePolicySetInput
) {
  const reason = input.reason.trim();
  if (reason.length < 3 || reason.length > 2_000) {
    throw new AgencyFeaturePolicyInvariantError('A policy reason is required');
  }
  const requested = new Set(input.allowedFeatureKeys);
  if (requested.size !== input.allowedFeatureKeys.length) {
    throw new AgencyFeaturePolicyInvariantError(
      'Feature keys in an allow-set must be unique'
    );
  }
  if (input.surfaces.length === 0) {
    throw new AgencyFeaturePolicyInvariantError('A feature surface is required');
  }
  const catalog = await transaction
    .select({
      key: featureCatalog.key,
      required: featureCatalog.required,
      availability: featureCatalog.availability,
      surface: featureCatalog.surface,
    })
    .from(featureCatalog)
    .where(
      and(
        inArray(featureCatalog.surface, [...input.surfaces]),
        isNull(featureCatalog.archivedAt),
        ne(featureCatalog.availability, 'retired')
      )
    )
    .orderBy(asc(featureCatalog.key));
  const catalogKeys = new Set(catalog.map(({ key }) => key));
  const unknown = [...requested].filter((key) => !catalogKeys.has(key));
  if (unknown.length > 0) {
    throw new AgencyFeaturePolicyInvariantError(
      `Unknown or unavailable feature: ${unknown.sort()[0]}`
    );
  }
  const restricted = catalog.find(
    ({ availability, key, required }) =>
      requested.has(key) && availability === 'restricted' && !required
  );
  if (restricted) {
    throw new AgencyFeaturePolicyInvariantError(
      `Restricted feature cannot be assigned: ${restricted.key}`
    );
  }

  const currentRows = await transaction
    .select()
    .from(agencyFeaturePolicies)
    .where(
      and(
        eq(
          agencyFeaturePolicies.partnerOrganizationId,
          input.partnerOrganizationId
        ),
        eq(
          agencyFeaturePolicies.distributorOrganizationId,
          input.distributorOrganizationId
        ),
        inArray(
          agencyFeaturePolicies.featureKey,
          catalog.map(({ key }) => key)
        )
      )
    )
    .for('update');
  const currentByKey = new Map(currentRows.map((row) => [row.featureKey, row]));
  const revokedFeatureKeys = catalog
    .filter((item) => {
      const current = currentByKey.get(item.key);
      const nextAllowed = item.required || requested.has(item.key);
      return current?.allowed === true && !nextAllowed;
    })
    .map(({ key }) => key)
    .sort();
  if (input.source === 'agency_management') {
    const confirmed = [...(input.confirmedRevokedFeatureKeys ?? [])].sort();
    if (
      confirmed.length !== revokedFeatureKeys.length
      || confirmed.some((key, index) => key !== revokedFeatureKeys[index])
    ) {
      throw new AgencyFeaturePolicyInvariantError(
        'Revocation impact confirmation is stale or incomplete'
      );
    }
  }
  const changedFeatureKeys: string[] = [];
  const revisions: Record<string, number> = {};
  const now = input.now ?? new Date();

  for (const item of catalog) {
    const current = currentByKey.get(item.key);
    const expectedRevision = input.expectedRevisions?.[item.key];
    if (
      expectedRevision !== undefined &&
      expectedRevision !== (current?.revision ?? 0)
    ) {
      throw new AgencyFeaturePolicyInvariantError(
        `Feature policy changed concurrently: ${item.key}`
      );
    }
    const allowed = item.required || requested.has(item.key);
    if (current?.allowed === allowed) {
      revisions[item.key] = current.revision;
      continue;
    }
    const revision = (current?.revision ?? 0) + 1;
    const versionId = crypto.randomUUID();
    const contentHash = await canonicalSha256({
      partnerOrganizationId: input.partnerOrganizationId,
      distributorOrganizationId: input.distributorOrganizationId,
      featureKey: item.key,
      revision,
      allowed,
      source: input.source,
      transferBehavior: input.transferBehavior,
    });

    if (current && current.effectiveGrantIds.length > 0) {
      const grants = await transaction
        .select({ id: entitlementGrants.id, status: entitlementGrants.status })
        .from(entitlementGrants)
        .where(
          and(
            inArray(entitlementGrants.id, current.effectiveGrantIds),
            ne(entitlementGrants.status, 'revoked')
          )
        )
        .for('update');
      for (const grant of grants) {
        await transaction
          .update(entitlementGrants)
          .set({
            status: 'revoked',
            updatedAt: now,
            updatedByUserId: input.actorUserId,
          })
          .where(
            and(
              eq(entitlementGrants.id, grant.id),
              eq(entitlementGrants.status, grant.status)
            )
          );
        await transaction.insert(entitlementGrantEvents).values({
          grantId: grant.id,
          fromStatus: grant.status,
          toStatus: 'revoked',
          actorUserId: input.actorUserId,
          source: 'agency_feature_policy',
          reason,
          occurredAt: now,
        });
      }
    }

    const grantId = crypto.randomUUID();
    const constraints = {};
    await transaction.insert(entitlementGrants).values({
      id: grantId,
      subjectOrganizationId: input.distributorOrganizationId,
      featureKey: item.key,
      sourceKind: 'partner',
      sourceOrganizationId: input.partnerOrganizationId,
      sourceReference: `agency-feature-policy-version:${versionId}`,
      effect: allowed ? 'allow' : 'deny',
      priority: 1_000,
      status: 'active',
      transferBehavior: input.transferBehavior,
      validFrom: now,
      validUntil: null,
      constraintSchemaVersion: 1,
      constraintHash: await canonicalSha256(constraints),
      constraints,
      createdAt: now,
      createdByUserId: input.actorUserId,
      updatedAt: now,
      updatedByUserId: input.actorUserId,
    });
    await transaction.insert(entitlementGrantEvents).values({
      grantId,
      fromStatus: null,
      toStatus: 'active',
      actorUserId: input.actorUserId,
      source: 'agency_feature_policy',
      reason,
      occurredAt: now,
    });
    const effectiveGrantIds = [grantId];
    await transaction.insert(agencyFeaturePolicyVersions).values({
      id: versionId,
      partnerOrganizationId: input.partnerOrganizationId,
      distributorOrganizationId: input.distributorOrganizationId,
      featureKey: item.key,
      revision,
      allowed,
      contentHash,
      source: input.source,
      effectiveGrantIds,
      transferBehavior: input.transferBehavior,
      reason,
      createdAt: now,
      createdByUserId: input.actorUserId,
    });
    await transaction
      .insert(agencyFeaturePolicies)
      .values({
        partnerOrganizationId: input.partnerOrganizationId,
        distributorOrganizationId: input.distributorOrganizationId,
        featureKey: item.key,
        allowed,
        revision,
        contentHash,
        source: input.source,
        effectiveGrantIds,
        transferBehavior: input.transferBehavior,
        updatedAt: now,
        updatedByUserId: input.actorUserId,
      })
      .onConflictDoUpdate({
        target: [
          agencyFeaturePolicies.partnerOrganizationId,
          agencyFeaturePolicies.distributorOrganizationId,
          agencyFeaturePolicies.featureKey,
        ],
        set: {
          allowed,
          revision,
          contentHash,
          source: input.source,
          effectiveGrantIds,
          transferBehavior: input.transferBehavior,
          updatedAt: now,
          updatedByUserId: input.actorUserId,
        },
      });
    if (item.surface !== 'configuration') {
      const expectedOperation = allowed
        ? item.surface === 'cardholder_app'
          ? ('marketer_assignment_reconcile' as const)
          : ('read_only_observation' as const)
        : ('distributor_card_cleanup' as const);
      const reconciliationStatus = allowed
        ? ('mapping_required' as const)
        : ('cleanup_pending' as const);
      await transaction
        .insert(agencyFeatureProviderProjections)
        .values({
          partnerOrganizationId: input.partnerOrganizationId,
          distributorOrganizationId: input.distributorOrganizationId,
          featureKey: item.key,
          desiredAllowed: allowed,
          desiredRevision: revision,
          desiredContentHash: contentHash,
          source: input.source,
          effectiveGrantIds,
          transferBehavior: input.transferBehavior,
          expectedOperation,
          reconciliationStatus,
          updatedAt: now,
          updatedByUserId: input.actorUserId,
        })
        .onConflictDoUpdate({
          target: [
            agencyFeatureProviderProjections.partnerOrganizationId,
            agencyFeatureProviderProjections.distributorOrganizationId,
            agencyFeatureProviderProjections.featureKey,
          ],
          set: {
            desiredAllowed: allowed,
            desiredRevision: revision,
            desiredContentHash: contentHash,
            source: input.source,
            effectiveGrantIds,
            transferBehavior: input.transferBehavior,
            expectedOperation,
            reconciliationStatus,
            lastAttemptAt: null,
            lastEvidence: null,
            safeErrorCode: null,
            safeErrorMessage: null,
            updatedAt: now,
            updatedByUserId: input.actorUserId,
          },
        });
    }
    changedFeatureKeys.push(item.key);
    revisions[item.key] = revision;
  }

  const effective = await recomputeEffectiveEntitlements(transaction, {
    subjectOrganizationId: input.distributorOrganizationId,
    featureKeys: changedFeatureKeys,
    evaluatedAt: now,
  });
  return {
    changedFeatureKeys,
    revisions,
    effective,
    allowedFeatureKeys: catalog
      .filter(({ key, required }) => required || requested.has(key))
      .map(({ key }) => key),
    allowedCount: catalog.filter(
      ({ key, required }) => required || requested.has(key)
    ).length,
  };
}

async function assertGovernedDistributor(
  transaction: DatabaseTransaction,
  input: { partnerOrganizationId: string; distributorOrganizationId: string }
) {
  const rows = await transaction
    .select({ id: organizations.id })
    .from(organizationRelationships)
    .innerJoin(
      organizations,
      eq(organizations.id, organizationRelationships.childOrganizationId)
    )
    .where(
      and(
        eq(
          organizationRelationships.parentOrganizationId,
          input.partnerOrganizationId
        ),
        eq(
          organizationRelationships.childOrganizationId,
          input.distributorOrganizationId
        ),
        eq(organizationRelationships.type, 'governs'),
        eq(organizationRelationships.status, 'active'),
        eq(organizations.type, 'distributor'),
        eq(organizations.status, 'active'),
        lte(organizationRelationships.validFrom, sql`current_timestamp`),
        or(
          isNull(organizationRelationships.validUntil),
          gt(organizationRelationships.validUntil, sql`current_timestamp`)
        )
      )
    )
    .limit(1);
  if (!rows[0]) {
    throw new AgencyFeaturePolicyInvariantError(
      'Active governed Distributor is required'
    );
  }
}

export async function loadAgencyFeaturePolicies(
  database: Database,
  input: {
    userId: string;
    partnerOrganizationId: string;
    distributorOrganizationId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.partnerOrganizationId,
      permissionKey: 'partner.distributors.read',
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      if (context.selectedOrganization.type !== 'partner') {
        throw new AgencyFeaturePolicyInvariantError('Partner workspace required');
      }
      await assertGovernedDistributor(transaction, input);
      const items = await transaction
        .select({
          key: featureCatalog.key,
          name: featureCatalog.name,
          description: featureCatalog.description,
          category: featureCatalog.category,
          surface: featureCatalog.surface,
          required: featureCatalog.required,
          presentation: featureCatalog.presentation,
          availability: featureCatalog.availability,
          allowed: agencyFeaturePolicies.allowed,
          revision: agencyFeaturePolicies.revision,
          transferBehavior: agencyFeaturePolicies.transferBehavior,
          effectiveStatus: effectiveEntitlements.status,
          updatedAt: agencyFeaturePolicies.updatedAt,
          providerReconciliationStatus:
            agencyFeatureProviderProjections.reconciliationStatus,
          providerExpectedOperation:
            agencyFeatureProviderProjections.expectedOperation,
          providerSafeErrorMessage:
            agencyFeatureProviderProjections.safeErrorMessage,
          providerSafeErrorCode:
            agencyFeatureProviderProjections.safeErrorCode,
          providerAssignmentId:
            agencyFeatureProviderProjections.providerAssignmentId,
          providerSyndicationId:
            agencyFeatureProviderProjections.providerSyndicationId,
          providerLastAttemptAt:
            agencyFeatureProviderProjections.lastAttemptAt,
        })
        .from(featureCatalog)
        .leftJoin(
          agencyFeaturePolicies,
          and(
            eq(agencyFeaturePolicies.featureKey, featureCatalog.key),
            eq(
              agencyFeaturePolicies.partnerOrganizationId,
              input.partnerOrganizationId
            ),
            eq(
              agencyFeaturePolicies.distributorOrganizationId,
              input.distributorOrganizationId
            )
          )
        )
        .leftJoin(
          agencyFeatureProviderProjections,
          and(
            eq(
              agencyFeatureProviderProjections.featureKey,
              featureCatalog.key
            ),
            eq(
              agencyFeatureProviderProjections.partnerOrganizationId,
              input.partnerOrganizationId
            ),
            eq(
              agencyFeatureProviderProjections.distributorOrganizationId,
              input.distributorOrganizationId
            )
          )
        )
        .leftJoin(
          effectiveEntitlements,
          and(
            eq(effectiveEntitlements.featureKey, featureCatalog.key),
            eq(
              effectiveEntitlements.subjectOrganizationId,
              input.distributorOrganizationId
            )
          )
        )
        .where(
          and(
            inArray(featureCatalog.surface, [
              'operational_module',
              'cardholder_app',
            ]),
            ne(featureCatalog.availability, 'retired'),
            isNull(featureCatalog.archivedAt)
          )
        )
        .orderBy(
          asc(featureCatalog.surface),
          asc(featureCatalog.category),
          asc(featureCatalog.name)
        );
      const history = await transaction
        .select({
          id: agencyFeaturePolicyVersions.id,
          featureKey: agencyFeaturePolicyVersions.featureKey,
          featureName: featureCatalog.name,
          revision: agencyFeaturePolicyVersions.revision,
          allowed: agencyFeaturePolicyVersions.allowed,
          source: agencyFeaturePolicyVersions.source,
          transferBehavior: agencyFeaturePolicyVersions.transferBehavior,
          reason: agencyFeaturePolicyVersions.reason,
          createdAt: agencyFeaturePolicyVersions.createdAt,
          createdByUserId: agencyFeaturePolicyVersions.createdByUserId,
        })
        .from(agencyFeaturePolicyVersions)
        .innerJoin(
          featureCatalog,
          eq(featureCatalog.key, agencyFeaturePolicyVersions.featureKey)
        )
        .where(
          and(
            eq(
              agencyFeaturePolicyVersions.partnerOrganizationId,
              input.partnerOrganizationId
            ),
            eq(
              agencyFeaturePolicyVersions.distributorOrganizationId,
              input.distributorOrganizationId
            )
          )
        )
        .orderBy(desc(agencyFeaturePolicyVersions.createdAt))
        .limit(100);
      return {
        partnerOrganizationId: input.partnerOrganizationId,
        distributorOrganizationId: input.distributorOrganizationId,
        items: items.map((item) => ({
          ...item,
          allowed: item.required || item.allowed === true,
          revision: item.revision ?? 0,
          transferBehavior: item.transferBehavior ?? 'revoke',
          effectiveStatus: item.effectiveStatus ?? 'not_entitled',
          updatedAt: item.updatedAt?.toISOString() ?? null,
          providerReconciliationStatus:
            item.providerReconciliationStatus ?? 'mapping_required',
          providerExpectedOperation:
            item.providerExpectedOperation ?? 'read_only_observation',
          providerLastAttemptAt:
            item.providerLastAttemptAt?.toISOString() ?? null,
        })),
        history: history.map((entry) => ({
          ...entry,
          createdAt: entry.createdAt.toISOString(),
        })),
      };
    }
  );
}

export type AgencyFeaturePoliciesModel = Awaited<
  ReturnType<typeof loadAgencyFeaturePolicies>
>;

export async function setAgencyFeatureAllowSet(
  database: Database,
  input: {
    userId: string;
    partnerOrganizationId: string;
    distributorOrganizationId: string;
    allowedFeatureKeys: readonly string[];
    surfaces: readonly FeatureSurface[];
    transferBehavior: EntitlementTransferBehavior;
    reason: string;
    expectedRevisions?: Readonly<Record<string, number>>;
    confirmedRevokedFeatureKeys?: readonly string[];
    idempotencyKey: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.partnerOrganizationId,
      permissionKey: 'partner.features.manage',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== 'partner') {
        throw new AgencyFeaturePolicyInvariantError('Partner workspace required');
      }
      await assertGovernedDistributor(transaction, input);
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.partnerOrganizationId,
        operation: 'agency.feature_policy.set',
        key: input.idempotencyKey,
        request: {
          distributorOrganizationId: input.distributorOrganizationId,
          allowedFeatureKeys: [...input.allowedFeatureKeys].sort(),
          surfaces: [...input.surfaces].sort(),
          transferBehavior: input.transferBehavior,
          reason: input.reason.trim(),
          expectedRevisions: input.expectedRevisions ?? {},
          confirmedRevokedFeatureKeys: [
            ...(input.confirmedRevokedFeatureKeys ?? []),
          ].sort(),
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed' || !claim.responseEnvelope) {
          throw new AgencyFeaturePolicyInvariantError(
            'Feature policy request is incomplete'
          );
        }
        return claim.responseEnvelope as {
          changedFeatureKeys: string[];
          revisions: Record<string, number>;
          allowedCount: number;
        };
      }
      const result = await applyAgencyFeaturePolicySet(transaction, {
        actorUserId: input.userId,
        partnerOrganizationId: input.partnerOrganizationId,
        distributorOrganizationId: input.distributorOrganizationId,
        allowedFeatureKeys: input.allowedFeatureKeys,
        surfaces: input.surfaces,
        source: 'agency_management',
        transferBehavior: input.transferBehavior,
        reason: input.reason,
        expectedRevisions: input.expectedRevisions,
        confirmedRevokedFeatureKeys: input.confirmedRevokedFeatureKeys,
      });
      const response = {
        changedFeatureKeys: result.changedFeatureKeys,
        revisions: result.revisions,
        allowedCount: result.allowedCount,
      };
      if (result.changedFeatureKeys.length > 0) {
        const changeHash = await canonicalSha256({
          distributorOrganizationId: input.distributorOrganizationId,
          revisions: result.revisions,
        });
        await enqueueOutboxJob(transaction, {
          type: 'agency.feature_policy.changed',
          schemaVersion: 1,
          aggregateType: 'organization',
          aggregateId: input.distributorOrganizationId,
          organizationId: input.partnerOrganizationId,
          payload: {
            actorUserId: input.userId,
            partnerOrganizationId: input.partnerOrganizationId,
            distributorOrganizationId: input.distributorOrganizationId,
            changedFeatureKeys: result.changedFeatureKeys,
            revisions: result.revisions,
          },
          idempotencyKey: `agency-feature-policy:${input.distributorOrganizationId}:${changeHash}`,
        });
        await appendAuditEvent(transaction, {
          ...auditActorFromAuthorization(input.userId, decision),
          selectedOrganizationId: input.partnerOrganizationId,
          targetType: 'organization',
          targetId: input.distributorOrganizationId,
          action: 'agency.feature_policy.changed',
          requestId: input.requestId,
          afterMetadata: {
            changedFeatureKeys: result.changedFeatureKeys,
            allowedCount: result.allowedCount,
            transferBehavior: input.transferBehavior,
          },
        });
      }
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'organization',
        resourceId: input.distributorOrganizationId,
      });
      return response;
    }
  );
}
