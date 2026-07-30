import {
  and,
  eq,
  gt,
  inArray,
  isNull,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import type { DatabaseTransaction } from '@/lib/db';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { canonicalSha256 } from '@/platform/idempotency';
import {
  resolveEntitlement,
  EntitlementInvariantError,
  type EntitlementConstraints,
  type EntitlementEffect,
  type EntitlementTransferBehavior,
  type EntitlementGrantStatus,
} from '../domain/entitlement';
import {
  distributorFeatures,
  effectiveEntitlementSources,
  effectiveEntitlements,
  entitlementGrantEvents,
  entitlementGrants,
  featureCatalog,
} from '../infrastructure/db/schema';

const ENTITLEMENT_ALGORITHM_VERSION = 1;

export async function issueEntitlementGrant(
  database: Database,
  input: {
    userId: string;
    subjectOrganizationId: string;
    featureKey: string;
    effect: EntitlementEffect;
    priority: number;
    constraints?: EntitlementConstraints;
    transferBehavior: EntitlementTransferBehavior;
    validFrom?: Date;
    validUntil?: Date | null;
    sourceReference: string;
    requestId: string;
  }
) {
  const constraints = normalizeEntitlementConstraints(input.constraints ?? {});
  if (!Number.isInteger(input.priority) || Math.abs(input.priority) > 100_000) {
    throw new EntitlementInvariantError('Entitlement priority is invalid');
  }
  const validFrom = input.validFrom ?? new Date();
  const validUntil = input.validUntil ?? null;
  if (validUntil && validUntil <= validFrom) {
    throw new EntitlementInvariantError('Entitlement validity is invalid');
  }
  const constraintHash = await canonicalSha256(constraints);
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.subjectOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== 'distributor') {
        throw new EntitlementInvariantError(
          'Entitlements require a Distributor workspace'
        );
      }
      if (decision.path === 'direct') {
        throw new EntitlementInvariantError(
          'A Distributor cannot grant its own entitlements'
        );
      }
      const features = await transaction
        .select({ key: featureCatalog.key })
        .from(featureCatalog)
        .where(eq(featureCatalog.key, input.featureKey))
        .limit(1);
      if (!features[0]) {
        throw new EntitlementInvariantError('Feature is not in the catalog');
      }
      const source =
        decision.path === 'platform'
          ? { kind: 'platform' as const, organizationId: null }
          : decision.path === 'inherited'
            ? {
                kind: 'partner' as const,
                organizationId: decision.governingPartnerOrganizationId,
              }
            : {
                kind: 'distributor' as const,
                organizationId: input.subjectOrganizationId,
              };
      if (source.kind === 'partner' && !source.organizationId) {
        throw new EntitlementInvariantError(
          'Inherited entitlement source is unavailable'
        );
      }
      const now = new Date();
      const rows = await transaction
        .insert(entitlementGrants)
        .values({
          subjectOrganizationId: input.subjectOrganizationId,
          featureKey: input.featureKey,
          sourceKind: source.kind,
          sourceOrganizationId: source.organizationId,
          sourceReference: input.sourceReference,
          effect: input.effect,
          priority: input.priority,
          status: 'active',
          transferBehavior: input.transferBehavior,
          validFrom,
          validUntil,
          constraintSchemaVersion: 1,
          constraintHash,
          constraints,
          createdAt: now,
          createdByUserId: input.userId,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .returning({ id: entitlementGrants.id });
      const grantId = rows[0]!.id;
      await transaction.insert(entitlementGrantEvents).values({
        grantId,
        fromStatus: null,
        toStatus: 'active',
        actorUserId: input.userId,
        source: 'configuration_entitlement',
        reason: input.sourceReference,
        occurredAt: now,
      });
      const [effective] = await recomputeEffectiveEntitlements(transaction, {
        subjectOrganizationId: input.subjectOrganizationId,
        featureKeys: [input.featureKey],
        evaluatedAt: now,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.subjectOrganizationId,
        targetType: 'entitlement_grant',
        targetId: grantId,
        action: 'configuration.entitlement_granted',
        requestId: input.requestId,
        afterMetadata: {
          featureKey: input.featureKey,
          effect: input.effect,
          priority: input.priority,
          transferBehavior: input.transferBehavior,
          sourceKind: source.kind,
          constraintHash,
          effectiveStatus: effective?.status ?? 'not_entitled',
        },
      });
      return {
        grantId,
        featureKey: input.featureKey,
        effect: input.effect,
        priority: input.priority,
        constraintHash,
        effective,
      };
    }
  );
}

function normalizeEntitlementConstraints(
  input: EntitlementConstraints
): EntitlementConstraints {
  const limits = Object.fromEntries(
    Object.entries(input.limits ?? {}).map(([key, value]) => {
      if (
        !/^[a-z][a-z0-9_]{0,79}$/.test(key)
        || !Number.isFinite(value)
        || value < 0
      ) {
        throw new EntitlementInvariantError(
          'Entitlement limit constraints are invalid'
        );
      }
      return [key, value];
    })
  );
  const allowedValues = Object.fromEntries(
    Object.entries(input.allowedValues ?? {}).map(([key, values]) => {
      if (
        !/^[a-z][a-z0-9_]{0,79}$/.test(key)
        || !Array.isArray(values)
        || values.length > 100
        || values.some(
          (value) =>
            typeof value !== 'string'
            || value.length === 0
            || value.length > 120
        )
      ) {
        throw new EntitlementInvariantError(
          'Entitlement allowed-value constraints are invalid'
        );
      }
      return [key, [...new Set(values)].sort()];
    })
  );
  return {
    ...(Object.keys(limits).length > 0 ? { limits } : {}),
    ...(Object.keys(allowedValues).length > 0 ? { allowedValues } : {}),
  };
}

export async function loadBlockingTransferEntitlements(
  transaction: DatabaseTransaction,
  input: { distributorOrganizationId: string; at?: Date }
) {
  const at = input.at ?? new Date();
  return transaction
    .select({
      grantId: entitlementGrants.id,
      featureKey: entitlementGrants.featureKey,
      transferBehavior: entitlementGrants.transferBehavior,
    })
    .from(entitlementGrants)
    .innerJoin(
      distributorFeatures,
      and(
        eq(
          distributorFeatures.distributorOrganizationId,
          entitlementGrants.subjectOrganizationId
        ),
        eq(distributorFeatures.featureKey, entitlementGrants.featureKey),
        eq(distributorFeatures.enabled, true)
      )
    )
    .where(
      and(
        eq(
          entitlementGrants.subjectOrganizationId,
          input.distributorOrganizationId
        ),
        eq(entitlementGrants.status, 'active'),
        eq(entitlementGrants.transferBehavior, 'requires_review'),
        sql`${entitlementGrants.validFrom} <= ${at}`,
        or(
          isNull(entitlementGrants.validUntil),
          gt(entitlementGrants.validUntil, at)
        )
      )
    );
}

export async function reconcileEntitlementsForTransfer(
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
  const grants = await transaction
    .select()
    .from(entitlementGrants)
    .where(
      and(
        eq(
          entitlementGrants.subjectOrganizationId,
          input.distributorOrganizationId
        ),
        inArray(entitlementGrants.status, [
          'active',
          'suspended',
          'pending_review',
        ])
      )
    )
    .for('update');

  const affectedFeatures = new Set<string>();
  let retained = 0;
  let revoked = 0;
  let inherited = 0;
  let requiresReview = 0;

  for (const grant of grants) {
    affectedFeatures.add(grant.featureKey);
    if (grant.transferBehavior === 'retain') {
      retained += 1;
      continue;
    }
    if (grant.transferBehavior === 'requires_review') {
      if (grant.status !== 'pending_review') {
        await transitionGrant(transaction, {
          grantId: grant.id,
          from: grant.status,
          to: 'pending_review',
          actorUserId: input.actorUserId,
          source: 'governance_transfer',
          reason: `Transfer ${input.transferId} requires entitlement review`,
          at: input.effectiveAt,
        });
      }
      requiresReview += 1;
      continue;
    }

    if (grant.status !== 'revoked') {
      await transitionGrant(transaction, {
        grantId: grant.id,
        from: grant.status,
        to: 'revoked',
        actorUserId: input.actorUserId,
        source: 'governance_transfer',
        reason: `Transfer ${input.transferId} ended the previous entitlement treatment`,
        at: input.effectiveAt,
      });
      revoked += 1;
    }
    if (grant.transferBehavior !== 'inherit_from_target') continue;

    const targetGrants = await transaction
      .select()
      .from(entitlementGrants)
      .where(
        and(
          eq(
            entitlementGrants.subjectOrganizationId,
            input.targetPartnerOrganizationId
          ),
          eq(entitlementGrants.featureKey, grant.featureKey),
          eq(entitlementGrants.status, 'active'),
          sql`${entitlementGrants.validFrom} <= ${input.effectiveAt}`,
          or(
            isNull(entitlementGrants.validUntil),
            gt(entitlementGrants.validUntil, input.effectiveAt)
          )
        )
      );
    for (const targetGrant of targetGrants) {
      const newGrantId = crypto.randomUUID();
      const sourceReference =
        `transfer:${input.transferId}:target-grant:${targetGrant.id}`;
      const inserted = await transaction
        .insert(entitlementGrants)
        .values({
          id: newGrantId,
          subjectOrganizationId: input.distributorOrganizationId,
          featureKey: targetGrant.featureKey,
          sourceKind: 'partner',
          sourceOrganizationId: input.targetPartnerOrganizationId,
          sourceReference,
          effect: targetGrant.effect,
          priority: targetGrant.priority,
          status: 'active',
          transferBehavior: targetGrant.transferBehavior,
          validFrom: input.effectiveAt,
          validUntil: targetGrant.validUntil,
          constraintSchemaVersion: targetGrant.constraintSchemaVersion,
          constraintHash: targetGrant.constraintHash,
          constraints: targetGrant.constraints,
          createdAt: input.effectiveAt,
          createdByUserId: input.actorUserId,
          updatedAt: input.effectiveAt,
          updatedByUserId: input.actorUserId,
        })
        .onConflictDoNothing()
        .returning({ id: entitlementGrants.id });
      if (inserted[0]) {
        await transaction.insert(entitlementGrantEvents).values({
          grantId: inserted[0].id,
          fromStatus: null,
          toStatus: 'active',
          actorUserId: input.actorUserId,
          source: 'governance_transfer',
          reason: `Inherited from target Partner through transfer ${input.transferId}`,
          occurredAt: input.effectiveAt,
        });
        inherited += 1;
      }
    }
  }

  await recomputeEffectiveEntitlements(transaction, {
    subjectOrganizationId: input.distributorOrganizationId,
    featureKeys: [...affectedFeatures],
    evaluatedAt: input.effectiveAt,
  });
  return {
    retained,
    revoked,
    inherited,
    requiresReview,
    affectedFeatureKeys: [...affectedFeatures].sort(),
  };
}

export async function recomputeEffectiveEntitlements(
  transaction: DatabaseTransaction,
  input: {
    subjectOrganizationId: string;
    featureKeys: readonly string[];
    evaluatedAt?: Date;
  }
) {
  if (input.featureKeys.length === 0) return [];
  const evaluatedAt = input.evaluatedAt ?? new Date();
  const rows = await transaction
    .select()
    .from(entitlementGrants)
    .where(
      and(
        eq(
          entitlementGrants.subjectOrganizationId,
          input.subjectOrganizationId
        ),
        inArray(entitlementGrants.featureKey, [...input.featureKeys]),
        ne(entitlementGrants.status, 'revoked')
      )
    );
  const results = [];
  for (const featureKey of [...new Set(input.featureKeys)].sort()) {
    const grants = rows.filter((grant) => grant.featureKey === featureKey);
    const current = grants.filter(
      (grant) =>
        grant.validFrom.getTime() <= evaluatedAt.getTime()
        && (!grant.validUntil
          || grant.validUntil.getTime() > evaluatedAt.getTime())
    );
    const resolved = resolveEntitlement(
      current.map((grant) => ({
        id: grant.id,
        effect: grant.effect,
        priority: grant.priority,
        status: grant.status,
        constraints: grant.constraints,
      }))
    );
    const contributing = current.filter(({ id }) =>
      resolved.contributingGrantIds.includes(id)
    );
    const futureBoundaries = grants.flatMap((grant) => [
      ...(grant.validFrom.getTime() > evaluatedAt.getTime()
        ? [grant.validFrom]
        : []),
      ...(grant.validUntil
        && grant.validUntil.getTime() > evaluatedAt.getTime()
        ? [grant.validUntil]
        : []),
    ]);
    const nextRecomputeAt = futureBoundaries.sort(
      (left, right) => left.getTime() - right.getTime()
    )[0] ?? null;
    const sourceRevision = await canonicalSha256(
      grants.map((grant) => ({
        id: grant.id,
        effect: grant.effect,
        priority: grant.priority,
        status: grant.status,
        validFrom: grant.validFrom.toISOString(),
        validUntil: grant.validUntil?.toISOString() ?? null,
        constraintHash: grant.constraintHash,
      }))
    );
    await transaction
      .insert(effectiveEntitlements)
      .values({
        subjectOrganizationId: input.subjectOrganizationId,
        featureKey,
        status: resolved.status,
        effectiveConstraints: resolved.constraints,
        algorithmVersion: ENTITLEMENT_ALGORITHM_VERSION,
        sourceRevision,
        evaluatedAt,
        nextRecomputeAt,
      })
      .onConflictDoUpdate({
        target: [
          effectiveEntitlements.subjectOrganizationId,
          effectiveEntitlements.featureKey,
        ],
        set: {
          status: resolved.status,
          algorithmVersion: ENTITLEMENT_ALGORITHM_VERSION,
          sourceRevision,
          evaluatedAt,
          nextRecomputeAt,
          effectiveConstraints: resolved.constraints,
        },
      });
    await transaction
      .delete(effectiveEntitlementSources)
      .where(
        and(
          eq(
            effectiveEntitlementSources.subjectOrganizationId,
            input.subjectOrganizationId
          ),
          eq(effectiveEntitlementSources.featureKey, featureKey)
        )
      );
    if (contributing.length > 0) {
      await transaction.insert(effectiveEntitlementSources).values(
        contributing.map(({ id }) => ({
          subjectOrganizationId: input.subjectOrganizationId,
          featureKey,
          grantId: id,
        }))
      );
    }
    results.push({
      featureKey,
      status: resolved.status,
      constraints: resolved.constraints,
      sourceRevision,
      nextRecomputeAt,
    });
  }
  return results;
}

async function transitionGrant(
  transaction: DatabaseTransaction,
  input: {
    grantId: string;
    from: EntitlementGrantStatus;
    to: EntitlementGrantStatus;
    actorUserId: string | null;
    source: string;
    reason: string;
    at: Date;
  }
) {
  const changed = await transaction
    .update(entitlementGrants)
    .set({
      status: input.to,
      updatedAt: input.at,
      updatedByUserId: input.actorUserId,
    })
    .where(
      and(
        eq(entitlementGrants.id, input.grantId),
        eq(entitlementGrants.status, input.from)
      )
    )
    .returning({ id: entitlementGrants.id });
  if (!changed[0]) throw new Error('Entitlement grant changed concurrently');
  await transaction.insert(entitlementGrantEvents).values({
    grantId: input.grantId,
    fromStatus: input.from,
    toStatus: input.to,
    actorUserId: input.actorUserId,
    source: input.source,
    reason: input.reason,
    occurredAt: input.at,
  });
}
