import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  max,
  ne,
  or,
} from 'drizzle-orm';
import type { Database, DatabaseExecutor, DatabaseTransaction } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import type { RequestContext } from '@/modules/identity-access/domain/authorization';
import {
  organizationRelationships,
} from '@/modules/organizations/infrastructure/db/schema';
import { canonicalSha256 } from '@/platform/idempotency';
import {
  configurationKinds,
  configurationKindsForAudience,
  configurationRegistry,
  ConfigurationInvariantError,
  normalizeAppCompositionDocument,
  parseConfigurationDocument,
  type AppCompositionV2,
  type ConfigurationAudience,
  type ConfigurationDocument,
  type ConfigurationKind,
  type ModerationMode,
} from '../domain/configuration';
import {
  configurationDrafts,
  configurationPublications,
  configurationRoots,
  configurationVersions,
  agencyFeaturePolicies,
  effectiveEntitlements,
  featureCatalog,
  moderationPolicies,
  moderationSubmissionEvents,
  moderationSubmissions,
  publishedConfigurationProjections,
} from '../infrastructure/db/schema';
import { recomputeEffectiveEntitlements } from './entitlements';

type ConfigurationProvenance = {
  source: 'partner_admin' | 'agency_provisioning';
  requestId: string;
  actorUserId: string;
};

/**
 * Seeds the initial app intent inside the Distributor provisioning
 * transaction. The baseline is immediately published because it is part of
 * the Agency-approved handoff; later edits use the normal moderation flow.
 */
export async function provisionInitialAppComposition(
  transaction: DatabaseTransaction,
  input: {
    actorUserId: string;
    distributorOrganizationId: string;
    organizationName: string;
    allowedFeatureKeys: readonly string[];
    preinstalledFeatureKeys: readonly string[];
    initialModules?: AppCompositionV2['modules'];
    requestId: string;
    now?: Date;
  }
) {
  const allowed = new Set(input.allowedFeatureKeys);
  const preinstalled = new Set(input.preinstalledFeatureKeys);
  if (
    allowed.size !== input.allowedFeatureKeys.length ||
    preinstalled.size !== input.preinstalledFeatureKeys.length
  ) {
    throw new ConfigurationInvariantError(
      'Initial app feature keys must be unique'
    );
  }
  for (const key of preinstalled) {
    if (!allowed.has(key)) {
      throw new ConfigurationInvariantError(
        'Only Agency-allowed apps can be pre-installed'
      );
    }
  }
  const catalog = await transaction
    .select({ key: featureCatalog.key, required: featureCatalog.required })
    .from(featureCatalog)
    .where(
      and(
        eq(featureCatalog.surface, 'cardholder_app'),
        inArray(featureCatalog.key, [...allowed]),
        ne(featureCatalog.availability, 'retired'),
        isNull(featureCatalog.archivedAt)
      )
    )
    .orderBy(asc(featureCatalog.key));
  if (catalog.length !== allowed.size) {
    throw new ConfigurationInvariantError(
      'Initial app composition contains an unavailable feature'
    );
  }
  const suppliedModules = input.initialModules
    ? [...input.initialModules].sort(
        (left, right) => left.order - right.order || left.key.localeCompare(right.key)
      )
    : null;
  if (suppliedModules) {
    const suppliedKeys = new Set(suppliedModules.map(({ key }) => key));
    if (
      suppliedKeys.size !== suppliedModules.length
      || suppliedModules.some(({ key }) => !allowed.has(key))
      || catalog.some(({ key, required }) => required && !suppliedKeys.has(key))
    ) {
      throw new ConfigurationInvariantError(
        'Initial app composition must use unique Agency-allowed keys and include required apps'
      );
    }
  }
  const ordered = suppliedModules ?? [
    ...catalog
      .filter(({ key, required }) => required || preinstalled.has(key))
      .map(({ key }) => ({ key, installState: 'preinstalled' as const, order: 0 })),
    ...catalog
      .filter(({ key, required }) => !required && !preinstalled.has(key))
      .map(({ key }) => ({ key, installState: 'available' as const, order: 0 })),
  ];
  const document = parseConfigurationDocument('app_composition', 2, {
    homeTitle: `Welcome to ${input.organizationName}`.slice(0, 120),
    modules: ordered.map(({ key, installState }, order) => ({
      key,
      installState,
      order,
    })),
  });
  const contentHash = await canonicalSha256(document);
  const now = input.now ?? new Date();
  const rootId = crypto.randomUUID();
  const versionId = crypto.randomUUID();
  const publicationId = crypto.randomUUID();
  const provenance: ConfigurationProvenance = {
    source: 'agency_provisioning',
    requestId: input.requestId,
    actorUserId: input.actorUserId,
  };
  await transaction.insert(configurationRoots).values({
    id: rootId,
    distributorOrganizationId: input.distributorOrganizationId,
    kind: 'app_composition',
    createdAt: now,
    createdByUserId: input.actorUserId,
  });
  await transaction.insert(configurationDrafts).values({
    rootId,
    revision: 1,
    schemaVersion: 2,
    contentHash,
    document: document as Record<string, unknown>,
    provenance,
    createdAt: now,
    createdByUserId: input.actorUserId,
    updatedAt: now,
    updatedByUserId: input.actorUserId,
  });
  await transaction.insert(configurationVersions).values({
    id: versionId,
    rootId,
    version: 1,
    sourceDraftRevision: 1,
    schemaVersion: 2,
    contentHash,
    document: document as Record<string, unknown>,
    provenance,
    status: 'published',
    createdAt: now,
    createdByUserId: input.actorUserId,
  });
  await transaction.insert(configurationPublications).values({
    id: publicationId,
    rootId,
    versionId,
    publicationNumber: 1,
    reason: 'Initial Agency-approved Distributor handoff',
    providerPublicationStatus: 'pending',
    publishedAt: now,
    publishedByUserId: input.actorUserId,
  });
  await transaction.insert(publishedConfigurationProjections).values({
    rootId,
    publicationId,
    versionId,
    publishedAt: now,
  });
  return {
    rootId,
    versionId,
    publicationId,
    contentHash,
    allowedCount: allowed.size,
    preinstalledCount: ordered.filter(
      ({ installState }) => installState === 'preinstalled'
    ).length,
  };
}

export async function saveConfigurationDraft(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    kind: ConfigurationKind;
    schemaVersion: number;
    expectedRevision: number;
    document: unknown;
    requestId: string;
  }
) {
  const document = parseConfigurationDocument(
    input.kind,
    input.schemaVersion,
    input.document
  );
  const contentHash = await canonicalSha256(document);
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.write',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      assertDistributorContext(context);
      if (input.kind === 'app_composition') {
        await assertAppCompositionWithinAgencyPolicy(transaction, {
          distributorOrganizationId: input.distributorOrganizationId,
          schemaVersion: input.schemaVersion,
          document,
        });
      }
      const now = new Date();
      const root = await loadRootForUpdate(
        transaction,
        input.distributorOrganizationId,
        input.kind
      );
      const provenance: ConfigurationProvenance = {
        source: 'partner_admin',
        requestId: input.requestId,
        actorUserId: input.userId,
      };
      let rootId: string;
      let revision: number;
      if (!root) {
        if (input.expectedRevision !== 0) {
          throw new ConfigurationInvariantError(
            'The draft was created by another editor',
            'configuration_revision_conflict'
          );
        }
        const created = await transaction
          .insert(configurationRoots)
          .values({
            distributorOrganizationId: input.distributorOrganizationId,
            kind: input.kind,
            createdAt: now,
            createdByUserId: input.userId,
          })
          .returning({ id: configurationRoots.id });
        rootId = created[0]!.id;
        revision = 1;
        await transaction.insert(configurationDrafts).values({
          rootId,
          revision,
          schemaVersion: input.schemaVersion,
          contentHash,
          document: document as Record<string, unknown>,
          provenance,
          createdAt: now,
          createdByUserId: input.userId,
          updatedAt: now,
          updatedByUserId: input.userId,
        });
      } else {
        rootId = root.id;
        const drafts = await transaction
          .select()
          .from(configurationDrafts)
          .where(eq(configurationDrafts.rootId, root.id))
          .limit(1)
          .for('update');
        const draft = drafts[0];
        if (
          draft
          && draft.revision !== input.expectedRevision
          && draft.schemaVersion === input.schemaVersion
          && draft.contentHash === contentHash
        ) {
          return {
            rootId,
            kind: input.kind,
            revision: draft.revision,
            schemaVersion: draft.schemaVersion,
            contentHash: draft.contentHash,
            document: parseConfigurationDocument(
              input.kind,
              draft.schemaVersion,
              draft.document
            ),
          };
        }
        if (!draft || draft.revision !== input.expectedRevision) {
          throw new ConfigurationInvariantError(
            'The draft changed after it was loaded',
            'configuration_revision_conflict'
          );
        }
        revision = draft.revision + 1;
        const changed = await transaction
          .update(configurationDrafts)
          .set({
            revision,
            schemaVersion: input.schemaVersion,
            contentHash,
            document: document as Record<string, unknown>,
            provenance,
            updatedAt: now,
            updatedByUserId: input.userId,
          })
          .where(
            and(
              eq(configurationDrafts.rootId, root.id),
              eq(configurationDrafts.revision, input.expectedRevision)
            )
          )
          .returning({ rootId: configurationDrafts.rootId });
        if (!changed[0]) {
          throw new ConfigurationInvariantError(
            'The draft changed after it was loaded',
            'configuration_revision_conflict'
          );
        }
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'configuration_root',
        targetId: rootId,
        action: 'configuration.draft_saved',
        requestId: input.requestId,
        afterMetadata: {
          kind: input.kind,
          revision,
          schemaVersion: input.schemaVersion,
          contentHash,
        },
      });
      return {
        rootId,
        kind: input.kind,
        revision,
        schemaVersion: input.schemaVersion,
        contentHash,
        document,
      };
    }
  );
}

export async function setModerationPolicy(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    configurationKind: ConfigurationKind | 'all';
    mode: ModerationMode;
    expectedRevision: number;
    validFrom?: Date;
    validUntil?: Date | null;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: 'distributor.moderation.decide',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const latest = await transaction
        .select({ value: max(moderationPolicies.revision) })
        .from(moderationPolicies)
        .where(
          and(
            eq(moderationPolicies.organizationId, input.organizationId),
            eq(
              moderationPolicies.configurationKind,
              input.configurationKind
            )
          )
        );
      const currentRevision = latest[0]?.value ?? 0;
      if (currentRevision !== input.expectedRevision) {
        throw new ConfigurationInvariantError(
          'The moderation policy changed after it was loaded',
          'moderation_policy_revision_conflict'
        );
      }
      const validFrom = input.validFrom ?? new Date();
      const validUntil = input.validUntil ?? null;
      if (validUntil && validUntil <= validFrom) {
        throw new ConfigurationInvariantError(
          'Moderation policy validity is invalid',
          'moderation_policy_invalid_validity'
        );
      }
      const revision = currentRevision + 1;
      const rows = await transaction
        .insert(moderationPolicies)
        .values({
          organizationId: input.organizationId,
          configurationKind: input.configurationKind,
          mode: input.mode,
          revision,
          validFrom,
          validUntil,
          createdAt: new Date(),
          createdByUserId: input.userId,
        })
        .returning({ id: moderationPolicies.id });
      const policyId = rows[0]!.id;
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.organizationId,
        targetType: 'moderation_policy',
        targetId: policyId,
        action: 'configuration.moderation_policy_created',
        requestId: input.requestId,
        afterMetadata: {
          configurationKind: input.configurationKind,
          mode: input.mode,
          revision,
          validFrom: validFrom.toISOString(),
          validUntil: validUntil?.toISOString() ?? null,
        },
      });
      return {
        policyId,
        organizationId: input.organizationId,
        configurationKind: input.configurationKind,
        mode: input.mode,
        revision,
        validFrom: validFrom.toISOString(),
        validUntil: validUntil?.toISOString() ?? null,
      };
    }
  );
}

export async function submitConfigurationForModeration(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    kind: ConfigurationKind;
    expectedRevision: number;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      assertDistributorContext(context);
      const root = await requireRootForUpdate(
        transaction,
        input.distributorOrganizationId,
        input.kind
      );
      const drafts = await transaction
        .select()
        .from(configurationDrafts)
        .where(eq(configurationDrafts.rootId, root.id))
        .limit(1)
        .for('update');
      const draft = drafts[0];
      if (!draft || draft.revision !== input.expectedRevision) {
        throw new ConfigurationInvariantError(
          'The submitted revision is no longer current',
          'configuration_revision_conflict'
        );
      }
      const document = parseConfigurationDocument(
        input.kind,
        draft.schemaVersion,
        draft.document
      );
      if (input.kind === 'app_composition') {
        await assertAppCompositionWithinAgencyPolicy(transaction, {
          distributorOrganizationId: input.distributorOrganizationId,
          schemaVersion: draft.schemaVersion,
          document,
        });
      }
      const existingSubmissions = await transaction
        .select({
          submissionId: moderationSubmissions.id,
          versionId: configurationVersions.id,
          version: configurationVersions.version,
          status: moderationSubmissions.status,
        })
        .from(configurationVersions)
        .innerJoin(
          moderationSubmissions,
          eq(
            moderationSubmissions.versionId,
            configurationVersions.id
          )
        )
        .where(
          and(
            eq(configurationVersions.rootId, root.id),
            eq(
              configurationVersions.sourceDraftRevision,
              draft.revision
            ),
            eq(configurationVersions.contentHash, draft.contentHash)
          )
        )
        .orderBy(desc(configurationVersions.version))
        .limit(1);
      if (existingSubmissions[0]) {
        const existing = existingSubmissions[0];
        return {
          rootId: root.id,
          versionId: existing.versionId,
          version: existing.version,
          submissionId: existing.submissionId,
          moderationStatus: existing.status,
          document,
        };
      }
      const policy = await resolveModerationPolicy(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        kind: input.kind,
      });
      const latest = await transaction
        .select({ value: max(configurationVersions.version) })
        .from(configurationVersions)
        .where(eq(configurationVersions.rootId, root.id));
      const version = (latest[0]?.value ?? 0) + 1;
      const now = new Date();

      const pending = await transaction
        .select({ id: moderationSubmissions.id })
        .from(moderationSubmissions)
        .where(
          and(
            eq(moderationSubmissions.rootId, root.id),
            eq(moderationSubmissions.status, 'pending')
          )
        )
        .for('update');
      for (const previous of pending) {
        await transaction
          .update(moderationSubmissions)
          .set({ status: 'superseded' })
          .where(eq(moderationSubmissions.id, previous.id));
        await transaction.insert(moderationSubmissionEvents).values({
          submissionId: previous.id,
          fromStatus: 'pending',
          toStatus: 'superseded',
          actorUserId: input.userId,
          reason: 'A newer draft revision was submitted',
          occurredAt: now,
        });
      }

      const approvedDirectly = policy.mode === 'direct';
      const createdVersions = await transaction
        .insert(configurationVersions)
        .values({
          rootId: root.id,
          version,
          sourceDraftRevision: draft.revision,
          schemaVersion: draft.schemaVersion,
          contentHash: draft.contentHash,
          document: document as Record<string, unknown>,
          provenance: draft.provenance,
          status: approvedDirectly ? 'approved' : 'pending_review',
          createdAt: now,
          createdByUserId: input.userId,
        })
        .returning({ id: configurationVersions.id });
      const versionId = createdVersions[0]!.id;
      const createdSubmissions = await transaction
        .insert(moderationSubmissions)
        .values({
          rootId: root.id,
          versionId,
          policyId: policy.id,
          policyMode: policy.mode,
          status: approvedDirectly ? 'approved' : 'pending',
          submittedAt: now,
          submittedByUserId: input.userId,
          decidedAt: approvedDirectly ? now : null,
          decidedByUserId: approvedDirectly ? input.userId : null,
          decisionReason: approvedDirectly
            ? 'Approved by the effective direct-publication policy'
            : null,
        })
        .returning({ id: moderationSubmissions.id });
      const submissionId = createdSubmissions[0]!.id;
      await transaction.insert(moderationSubmissionEvents).values({
        submissionId,
        fromStatus: null,
        toStatus: approvedDirectly ? 'approved' : 'pending',
        actorUserId: input.userId,
        reason: approvedDirectly
          ? 'Effective direct-publication policy'
          : 'Submitted for moderation',
        occurredAt: now,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'configuration_version',
        targetId: versionId,
        action: 'configuration.submitted',
        requestId: input.requestId,
        afterMetadata: {
          kind: input.kind,
          version,
          sourceDraftRevision: draft.revision,
          contentHash: draft.contentHash,
          policyMode: policy.mode,
          moderationStatus: approvedDirectly ? 'approved' : 'pending',
        },
      });
      return {
        rootId: root.id,
        versionId,
        version,
        submissionId,
        moderationStatus: approvedDirectly
          ? ('approved' as const)
          : ('pending' as const),
        document,
      };
    }
  );
}

export async function decideConfigurationModeration(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    submissionId: string;
    decision: 'approve' | 'reject';
    reason: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.moderation.decide',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      assertDistributorContext(context);
      const rows = await transaction
        .select({
          id: moderationSubmissions.id,
          status: moderationSubmissions.status,
          versionId: moderationSubmissions.versionId,
          rootId: moderationSubmissions.rootId,
          kind: configurationRoots.kind,
          distributorOrganizationId:
            configurationRoots.distributorOrganizationId,
        })
        .from(moderationSubmissions)
        .innerJoin(
          configurationRoots,
          eq(configurationRoots.id, moderationSubmissions.rootId)
        )
        .where(eq(moderationSubmissions.id, input.submissionId))
        .limit(1)
        .for('update');
      const submission = rows[0];
      if (
        !submission
        || submission.distributorOrganizationId
          !== input.distributorOrganizationId
      ) {
        throw new ConfigurationInvariantError(
          'Moderation submission was not found',
          'moderation_submission_not_found'
        );
      }
      if (
        submission.status === 'approved'
        && input.decision === 'approve'
      ) {
        return {
          submissionId: input.submissionId,
          versionId: submission.versionId,
          status: 'approved' as const,
        };
      }
      if (
        submission.status === 'rejected'
        && input.decision === 'reject'
      ) {
        return {
          submissionId: input.submissionId,
          versionId: submission.versionId,
          status: 'rejected' as const,
        };
      }
      if (submission.status !== 'pending') {
        throw new ConfigurationInvariantError(
          'Only a pending submission can be decided',
          'moderation_submission_final'
        );
      }
      const now = new Date();
      const nextStatus =
        input.decision === 'approve' ? ('approved' as const) : ('rejected' as const);
      await transaction
        .update(moderationSubmissions)
        .set({
          status: nextStatus,
          decidedAt: now,
          decidedByUserId: input.userId,
          decisionReason: input.reason,
        })
        .where(eq(moderationSubmissions.id, input.submissionId));
      await transaction
        .update(configurationVersions)
        .set({
          status:
            input.decision === 'approve' ? 'approved' : 'rejected',
        })
        .where(eq(configurationVersions.id, submission.versionId));
      await transaction.insert(moderationSubmissionEvents).values({
        submissionId: input.submissionId,
        fromStatus: 'pending',
        toStatus: nextStatus,
        actorUserId: input.userId,
        reason: input.reason,
        occurredAt: now,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'moderation_submission',
        targetId: input.submissionId,
        action: `configuration.moderation_${nextStatus}`,
        requestId: input.requestId,
        afterMetadata: {
          kind: submission.kind,
          versionId: submission.versionId,
          status: nextStatus,
          reason: input.reason,
        },
      });
      return {
        submissionId: input.submissionId,
        versionId: submission.versionId,
        status: nextStatus,
      };
    }
  );
}

export async function publishConfigurationVersion(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    kind: ConfigurationKind;
    versionId: string;
    reason?: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      assertDistributorContext(context);
      const root = await requireRootForUpdate(
        transaction,
        input.distributorOrganizationId,
        input.kind
      );
      const versions = await transaction
        .select()
        .from(configurationVersions)
        .where(
          and(
            eq(configurationVersions.id, input.versionId),
            eq(configurationVersions.rootId, root.id)
          )
        )
        .limit(1)
        .for('update');
      const version = versions[0];
      if (!version) {
        throw new ConfigurationInvariantError(
          'Configuration version was not found',
          'configuration_version_not_found'
        );
      }
      const current = await transaction
        .select({
          publicationId: configurationPublications.id,
          publicationNumber:
            configurationPublications.publicationNumber,
          versionId: publishedConfigurationProjections.versionId,
          publishedAt: publishedConfigurationProjections.publishedAt,
        })
        .from(publishedConfigurationProjections)
        .innerJoin(
          configurationPublications,
          eq(
            configurationPublications.id,
            publishedConfigurationProjections.publicationId
          )
        )
        .where(eq(publishedConfigurationProjections.rootId, root.id))
        .limit(1)
        .for('update');
      if (current[0]?.versionId === version.id) {
        return {
          publicationId: current[0].publicationId,
          publicationNumber: current[0].publicationNumber,
          rootId: root.id,
          versionId: version.id,
          version: version.version,
          kind: input.kind,
          publishedAt: current[0].publishedAt.toISOString(),
          providerPublicationStatus: 'not_requested' as const,
        };
      }
      if (!['approved', 'superseded'].includes(version.status)) {
        throw new ConfigurationInvariantError(
          'Only an approved version can be published',
          'configuration_version_not_publishable'
        );
      }
      parseConfigurationDocument(
        input.kind,
        version.schemaVersion,
        version.document
      );
      if (input.kind === 'app_composition') {
        await assertAppCompositionWithinAgencyPolicy(transaction, {
          distributorOrganizationId: input.distributorOrganizationId,
          schemaVersion: version.schemaVersion,
          document: version.document,
        });
      }
      await assertConfigurationEntitled(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        kind: input.kind,
      });
      const latest = await transaction
        .select({ value: max(configurationPublications.publicationNumber) })
        .from(configurationPublications)
        .where(eq(configurationPublications.rootId, root.id));
      const publicationNumber = (latest[0]?.value ?? 0) + 1;
      const now = new Date();
      if (current[0]) {
        await transaction
          .update(configurationVersions)
          .set({ status: 'superseded' })
          .where(eq(configurationVersions.id, current[0].versionId));
      }
      await transaction
        .update(configurationVersions)
        .set({ status: 'published' })
        .where(eq(configurationVersions.id, version.id));
      const publications = await transaction
        .insert(configurationPublications)
        .values({
          rootId: root.id,
          versionId: version.id,
          publicationNumber,
          reason: input.reason ?? null,
          providerPublicationStatus: 'not_requested',
          publishedAt: now,
          publishedByUserId: input.userId,
        })
        .returning({ id: configurationPublications.id });
      const publicationId = publications[0]!.id;
      await transaction
        .insert(publishedConfigurationProjections)
        .values({
          rootId: root.id,
          publicationId,
          versionId: version.id,
          publishedAt: now,
        })
        .onConflictDoUpdate({
          target: publishedConfigurationProjections.rootId,
          set: {
            publicationId,
            versionId: version.id,
            publishedAt: now,
          },
        });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'configuration_publication',
        targetId: publicationId,
        action: 'configuration.published',
        requestId: input.requestId,
        beforeMetadata: {
          versionId: current[0]?.versionId ?? null,
        },
        afterMetadata: {
          kind: input.kind,
          versionId: version.id,
          version: version.version,
          contentHash: version.contentHash,
          publicationNumber,
          providerPublicationStatus: 'not_requested',
        },
      });
      return {
        publicationId,
        publicationNumber,
        rootId: root.id,
        versionId: version.id,
        version: version.version,
        kind: input.kind,
        publishedAt: now.toISOString(),
        providerPublicationStatus: 'not_requested' as const,
      };
    }
  );
}

export async function assertAppCompositionWithinAgencyPolicy(
  transaction: DatabaseTransaction,
  input: {
    distributorOrganizationId: string;
    schemaVersion: number;
    document: unknown;
  }
) {
  const composition = normalizeAppCompositionDocument(
    input.schemaVersion,
    input.document
  );
  const featureKeys = composition.modules.map(({ key }) => key);
  if (featureKeys.length === 0) return;
  const rows = await transaction
    .select({
      key: featureCatalog.key,
      required: featureCatalog.required,
      availability: featureCatalog.availability,
      policyAllowed: agencyFeaturePolicies.allowed,
      effectiveStatus: effectiveEntitlements.status,
    })
    .from(featureCatalog)
    .leftJoin(
      agencyFeaturePolicies,
      and(
        eq(agencyFeaturePolicies.featureKey, featureCatalog.key),
        eq(
          agencyFeaturePolicies.distributorOrganizationId,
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
        inArray(featureCatalog.key, featureKeys),
        eq(featureCatalog.surface, 'cardholder_app'),
        isNull(featureCatalog.archivedAt)
      )
    );
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const invalid = featureKeys.find((key) => {
    const row = byKey.get(key);
    return (
      !row ||
      row.availability === 'retired' ||
      (!row.required &&
        row.policyAllowed !== true &&
        (row.policyAllowed !== null || row.effectiveStatus !== 'entitled'))
    );
  });
  if (invalid) {
    throw new ConfigurationInvariantError(
      `App composition exceeds Agency policy: ${invalid}`,
      'configuration_not_entitled'
    );
  }
}

export async function loadConfigurationWorkspace(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.read',
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      assertDistributorContext(context);
      const roots = await transaction
        .select({
          rootId: configurationRoots.id,
          kind: configurationRoots.kind,
          revision: configurationDrafts.revision,
          schemaVersion: configurationDrafts.schemaVersion,
          contentHash: configurationDrafts.contentHash,
          document: configurationDrafts.document,
          updatedAt: configurationDrafts.updatedAt,
          publishedVersionId: publishedConfigurationProjections.versionId,
          publishedAt: publishedConfigurationProjections.publishedAt,
        })
        .from(configurationRoots)
        .leftJoin(
          configurationDrafts,
          eq(configurationDrafts.rootId, configurationRoots.id)
        )
        .leftJoin(
          publishedConfigurationProjections,
          eq(
            publishedConfigurationProjections.rootId,
            configurationRoots.id
          )
        )
        .where(
          eq(
            configurationRoots.distributorOrganizationId,
            input.distributorOrganizationId
          )
        );
      const submissions = await transaction
        .select({
          id: moderationSubmissions.id,
          rootId: moderationSubmissions.rootId,
          versionId: moderationSubmissions.versionId,
          status: moderationSubmissions.status,
          policyMode: moderationSubmissions.policyMode,
          submittedAt: moderationSubmissions.submittedAt,
          decidedAt: moderationSubmissions.decidedAt,
          decisionReason: moderationSubmissions.decisionReason,
          version: configurationVersions.version,
          schemaVersion: configurationVersions.schemaVersion,
          contentHash: configurationVersions.contentHash,
          document: configurationVersions.document,
        })
        .from(moderationSubmissions)
        .innerJoin(
          configurationRoots,
          eq(configurationRoots.id, moderationSubmissions.rootId)
        )
        .innerJoin(
          configurationVersions,
          eq(configurationVersions.id, moderationSubmissions.versionId)
        )
        .where(
          eq(
            configurationRoots.distributorOrganizationId,
            input.distributorOrganizationId
          )
        )
        .orderBy(desc(moderationSubmissions.submittedAt));
      const publishedVersions = await transaction
        .select({
          rootId: publishedConfigurationProjections.rootId,
          versionId: configurationVersions.id,
          version: configurationVersions.version,
          contentHash: configurationVersions.contentHash,
          document: configurationVersions.document,
        })
        .from(publishedConfigurationProjections)
        .innerJoin(
          configurationVersions,
          eq(
            configurationVersions.id,
            publishedConfigurationProjections.versionId
          )
        )
        .innerJoin(
          configurationRoots,
          eq(configurationRoots.id, publishedConfigurationProjections.rootId)
        )
        .where(
          eq(
            configurationRoots.distributorOrganizationId,
            input.distributorOrganizationId
          )
        );
      const entitlements = await transaction
        .select({
          featureKey: effectiveEntitlements.featureKey,
          status: effectiveEntitlements.status,
          constraints: effectiveEntitlements.effectiveConstraints,
          evaluatedAt: effectiveEntitlements.evaluatedAt,
          nextRecomputeAt: effectiveEntitlements.nextRecomputeAt,
        })
        .from(effectiveEntitlements)
        .where(
          and(
            eq(
              effectiveEntitlements.subjectOrganizationId,
              input.distributorOrganizationId
            ),
            inArray(
              effectiveEntitlements.featureKey,
              configurationKinds.map(
                (kind) => configurationRegistry[kind].entitlementKey
              )
            )
          )
        );
      return {
        distributorOrganizationId: input.distributorOrganizationId,
        configurations: configurationKinds.map((kind) => {
          const row = roots.find((candidate) => candidate.kind === kind);
          return {
            kind,
            schemaVersion:
              row?.schemaVersion ?? configurationRegistry[kind].schemaVersion,
            currentSchemaVersion: configurationRegistry[kind].schemaVersion,
            publishOrder: configurationRegistry[kind].publishOrder,
            entitlementKey: configurationRegistry[kind].entitlementKey,
            entitlement:
              entitlements.find(
                ({ featureKey }) =>
                  featureKey === configurationRegistry[kind].entitlementKey
              ) ?? {
                featureKey: configurationRegistry[kind].entitlementKey,
                status: 'not_entitled' as const,
                constraints: {},
                evaluatedAt: null,
                nextRecomputeAt: null,
              },
            draft: row?.revision
              ? {
                  rootId: row.rootId,
                  revision: row.revision,
                  schemaVersion: row.schemaVersion,
                  contentHash: row.contentHash,
                  document: row.document,
                  updatedAt: row.updatedAt?.toISOString() ?? null,
                }
              : null,
            publication: row?.publishedVersionId
              ? {
                  versionId: row.publishedVersionId,
                  publishedAt: row.publishedAt?.toISOString() ?? null,
                }
              : null,
            submissions: row
              ? submissions
                  .filter(({ rootId }) => rootId === row.rootId)
                  .map((submission) => ({
                    ...submission,
                    submittedAt: submission.submittedAt.toISOString(),
                    decidedAt: submission.decidedAt?.toISOString() ?? null,
                    comparison: {
                      submitted: {
                        version: submission.version,
                        schemaVersion: submission.schemaVersion,
                        contentHash: submission.contentHash,
                        document: submission.document,
                      },
                      currentPublished:
                        publishedVersions.find(
                          ({ rootId }) => rootId === row.rootId
                        ) ?? null,
                    },
                  }))
              : [],
          };
        }),
      };
    }
  );
}

/**
 * Server-side projection used by public, signup, cardholder, and admin
 * consumers. It never reads drafts and validates every stored document before
 * returning it.
 */
export async function loadPublishedConfigurationProjection(
  database: DatabaseExecutor,
  input: {
    distributorOrganizationId: string;
    audience: ConfigurationAudience;
  }
) {
  const requestedKinds = configurationKindsForAudience(input.audience);
  const rows = await database
    .select({
      kind: configurationRoots.kind,
      schemaVersion: configurationVersions.schemaVersion,
      document: configurationVersions.document,
      contentHash: configurationVersions.contentHash,
      version: configurationVersions.version,
      publicationId: configurationPublications.id,
      publicationNumber: configurationPublications.publicationNumber,
      publishedAt: configurationPublications.publishedAt,
    })
    .from(configurationRoots)
    .innerJoin(
      publishedConfigurationProjections,
      eq(publishedConfigurationProjections.rootId, configurationRoots.id)
    )
    .innerJoin(
      configurationVersions,
      eq(
        configurationVersions.id,
        publishedConfigurationProjections.versionId
      )
    )
    .innerJoin(
      configurationPublications,
      eq(
        configurationPublications.id,
        publishedConfigurationProjections.publicationId
      )
    )
    .where(
      and(
        eq(
          configurationRoots.distributorOrganizationId,
          input.distributorOrganizationId
        ),
        inArray(configurationRoots.kind, requestedKinds)
      )
    )
    .orderBy(asc(configurationRoots.kind));
  const byKind = new Map(rows.map((row) => [row.kind, row]));
  return {
    distributorOrganizationId: input.distributorOrganizationId,
    audience: input.audience,
    configurations: requestedKinds.flatMap((kind) => {
      const row = byKind.get(kind);
      if (!row) return [];
      const document = parseConfigurationDocument(
        kind,
        row.schemaVersion,
        row.document
      );
      return [{
        kind,
        publishOrder: configurationRegistry[kind].publishOrder,
        schemaVersion: row.schemaVersion,
        version: row.version,
        contentHash: row.contentHash,
        publicationId: row.publicationId,
        publicationNumber: row.publicationNumber,
        publishedAt: row.publishedAt.toISOString(),
        document,
      }];
    }),
  };
}

async function assertConfigurationEntitled(
  transaction: DatabaseTransaction,
  input: {
    distributorOrganizationId: string;
    kind: ConfigurationKind;
  }
) {
  const featureKey = configurationRegistry[input.kind].entitlementKey;
  const features = await transaction
    .select({ key: featureCatalog.key })
    .from(featureCatalog)
    .where(eq(featureCatalog.key, featureKey))
    .limit(1);
  if (!features[0]) {
    throw new ConfigurationInvariantError(
      'The configuration capability is not present in the feature catalog',
      'configuration_not_entitled'
    );
  }
  await recomputeEffectiveEntitlements(transaction, {
    subjectOrganizationId: input.distributorOrganizationId,
    featureKeys: [featureKey],
  });
  const rows = await transaction
    .select({
      status: effectiveEntitlements.status,
      constraints: effectiveEntitlements.effectiveConstraints,
    })
    .from(effectiveEntitlements)
    .where(
      and(
        eq(
          effectiveEntitlements.subjectOrganizationId,
          input.distributorOrganizationId
        ),
        eq(effectiveEntitlements.featureKey, featureKey)
      )
    )
    .limit(1);
  if (rows[0]?.status !== 'entitled') {
    throw new ConfigurationInvariantError(
      'The Distributor is not entitled to publish this configuration',
      'configuration_not_entitled'
    );
  }
  return rows[0];
}

async function resolveModerationPolicy(
  transaction: DatabaseTransaction,
  input: {
    distributorOrganizationId: string;
    kind: ConfigurationKind;
    at?: Date;
  }
): Promise<{ id: string | null; mode: ModerationMode }> {
  const at = input.at ?? new Date();
  const governance = await transaction
    .select({
      partnerOrganizationId: organizationRelationships.parentOrganizationId,
    })
    .from(organizationRelationships)
    .where(
      and(
        eq(
          organizationRelationships.childOrganizationId,
          input.distributorOrganizationId
        ),
        eq(organizationRelationships.type, 'governs'),
        eq(organizationRelationships.status, 'active'),
        lte(organizationRelationships.validFrom, at),
        or(
          isNull(organizationRelationships.validUntil),
          gt(organizationRelationships.validUntil, at)
        )
      )
    )
    .limit(1);
  const organizationIds = [
    input.distributorOrganizationId,
    ...(governance[0] ? [governance[0].partnerOrganizationId] : []),
  ];
  const policies = await transaction
    .select()
    .from(moderationPolicies)
    .where(
      and(
        inArray(moderationPolicies.organizationId, organizationIds),
        inArray(moderationPolicies.configurationKind, [input.kind, 'all']),
        lte(moderationPolicies.validFrom, at),
        or(
          isNull(moderationPolicies.validUntil),
          gt(moderationPolicies.validUntil, at)
        )
      )
    )
    .orderBy(desc(moderationPolicies.revision));
  const ranked = policies.sort((left, right) => {
    const leftRank =
      (left.organizationId === input.distributorOrganizationId ? 4 : 0)
      + (left.configurationKind === input.kind ? 2 : 0);
    const rightRank =
      (right.organizationId === input.distributorOrganizationId ? 4 : 0)
      + (right.configurationKind === input.kind ? 2 : 0);
    return rightRank - leftRank || right.revision - left.revision;
  });
  const policy = ranked[0];
  return policy
    ? { id: policy.id, mode: policy.mode }
    : { id: null, mode: 'review_required' };
}

async function loadRootForUpdate(
  transaction: DatabaseTransaction,
  distributorOrganizationId: string,
  kind: ConfigurationKind
) {
  const rows = await transaction
    .select({ id: configurationRoots.id, kind: configurationRoots.kind })
    .from(configurationRoots)
    .where(
      and(
        eq(
          configurationRoots.distributorOrganizationId,
          distributorOrganizationId
        ),
        eq(configurationRoots.kind, kind)
      )
    )
    .limit(1)
    .for('update');
  return rows[0] ?? null;
}

async function requireRootForUpdate(
  transaction: DatabaseTransaction,
  distributorOrganizationId: string,
  kind: ConfigurationKind
) {
  const root = await loadRootForUpdate(
    transaction,
    distributorOrganizationId,
    kind
  );
  if (!root) {
    throw new ConfigurationInvariantError(
      'Configuration root was not found',
      'configuration_not_found'
    );
  }
  return root;
}

function assertDistributorContext(context: RequestContext) {
  if (context.selectedOrganization.type !== 'distributor') {
    throw new ConfigurationInvariantError(
      'A Distributor workspace is required',
      'distributor_workspace_required'
    );
  }
}

export type ConfigurationPreview = {
  kind: ConfigurationKind;
  schemaVersion: number;
  document: ConfigurationDocument;
};
