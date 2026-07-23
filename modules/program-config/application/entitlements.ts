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
import { canonicalSha256 } from '@/platform/idempotency';
import type { EntitlementGrantStatus } from '../domain/entitlement';
import {
  distributorFeatures,
  effectiveEntitlementSources,
  effectiveEntitlements,
  entitlementGrantEvents,
  entitlementGrants,
} from '../infrastructure/db/schema';

const ENTITLEMENT_ALGORITHM_VERSION = 1;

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
    const contributing = current.filter(({ status }) =>
      status === 'active' || status === 'pending_review'
    );
    const status = current.some(({ status }) => status === 'pending_review')
      ? 'pending_review' as const
      : current.some(({ status }) => status === 'active')
        ? 'entitled' as const
        : 'not_entitled' as const;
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
        status,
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
          status,
          algorithmVersion: ENTITLEMENT_ALGORITHM_VERSION,
          sourceRevision,
          evaluatedAt,
          nextRecomputeAt,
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
    results.push({ featureKey, status, sourceRevision, nextRecomputeAt });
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
