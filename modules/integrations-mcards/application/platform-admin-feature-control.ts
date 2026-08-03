import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { canonicalSha256 } from '@/platform/idempotency';
import type {
  ProviderConnection,
  ProviderRequestEvidence,
} from '../domain/provider-adapter';
import {
  parseProviderFeatureControlDocument,
  type ProviderFeatureControlDocument,
} from '../domain/provider-feature-control';
import { ProviderCommandInvariantError } from '../domain/provider-command';
import {
  providerCommandIntents,
  providerFeatureAssets,
  providerFeatureCatalogLinks,
  providerFeatureDrafts,
  providerFeaturePublications,
  providerFeatureVersions,
} from '../infrastructure/db/schema';
import { distributionOperations } from '../infrastructure/http/distribution-operations';
import { mensaAdminOperations } from '../infrastructure/http/mensa-admin-operations';
import {
  createMCardsProviderPorts,
  type MCardsProviderPorts,
} from '../infrastructure/http/provider-ports';
import { resolveActiveProviderConnection } from './connection-resolution';

const featureKeyPattern = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/;

type Dependencies = {
  ports?: MCardsProviderPorts;
};

export async function savePlatformAdminFeatureDraft(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    expectedRevision: number | null;
    document: unknown;
    requestId: string;
  }
) {
  assertFeatureKey(input.featureKey);
  const document = parseProviderFeatureControlDocument(input.document);
  const contentHash = await canonicalSha256(document);
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const link = await loadFeatureLink(transaction, input);
      const existing = await transaction
        .select()
        .from(providerFeatureDrafts)
        .where(
          and(
            eq(providerFeatureDrafts.connectionId, input.connectionId),
            eq(providerFeatureDrafts.featureKey, input.featureKey)
          )
        )
        .limit(1)
        .for('update');
      const draft = existing[0];
      if (
        (!draft && input.expectedRevision !== null)
        || (draft && input.expectedRevision !== draft.revision)
      ) {
        throw new ProviderCommandInvariantError(
          'The provider feature draft changed; reload before saving',
          'provider_feature_draft_conflict'
        );
      }
      if (draft?.contentHash === contentHash) return draftResult(draft);
      const now = new Date();
      const rows = draft
        ? await transaction
            .update(providerFeatureDrafts)
            .set({
              revision: draft.revision + 1,
              document,
              contentHash,
              updatedAt: now,
              updatedByUserId: input.userId,
            })
            .where(
              and(
                eq(providerFeatureDrafts.connectionId, input.connectionId),
                eq(providerFeatureDrafts.featureKey, input.featureKey),
                eq(providerFeatureDrafts.revision, draft.revision)
              )
            )
            .returning()
        : await transaction
            .insert(providerFeatureDrafts)
            .values({
              connectionId: input.connectionId,
              featureKey: input.featureKey,
              providerFeatureExternalId: link.providerFeatureExternalId,
              revision: 1,
              schemaVersion: 1,
              document,
              contentHash,
              createdAt: now,
              createdByUserId: input.userId,
              updatedAt: now,
              updatedByUserId: input.userId,
            })
            .returning();
      const saved = rows[0];
      if (!saved) {
        throw new ProviderCommandInvariantError(
          'The provider feature draft changed; reload before saving',
          'provider_feature_draft_conflict'
        );
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: null,
        targetType: 'provider_feature_draft',
        targetId: link.providerFeatureExternalId,
        action: draft
          ? 'mcards.admin_feature_draft_updated'
          : 'mcards.admin_feature_draft_created',
        requestId: input.requestId,
        afterMetadata: {
          connectionId: input.connectionId,
          featureKey: input.featureKey,
          revision: saved.revision,
          contentHash,
          containsGatedDistributionIntent: Boolean(
            document.distributionIntent
          ),
        },
      });
      return draftResult(saved);
    }
  );
}

export async function approvePlatformAdminFeatureDraft(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    expectedRevision: number;
    reason: string;
    confirmed: boolean;
    requestId: string;
  }
) {
  assertFeatureKey(input.featureKey);
  const reason = input.reason.trim();
  if (!input.confirmed || reason.length < 8 || reason.length > 2_000) {
    throw new ProviderCommandInvariantError(
      'Explicit confirmation and an approval reason are required',
      'provider_feature_approval_invalid'
    );
  }
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`${input.connectionId}:${input.featureKey}`}, 0))`
      );
      const link = await loadFeatureLink(transaction, input);
      const drafts = await transaction
        .select()
        .from(providerFeatureDrafts)
        .where(
          and(
            eq(providerFeatureDrafts.connectionId, input.connectionId),
            eq(providerFeatureDrafts.featureKey, input.featureKey),
            eq(providerFeatureDrafts.revision, input.expectedRevision)
          )
        )
        .limit(1);
      const draft = drafts[0];
      if (!draft) {
        throw new ProviderCommandInvariantError(
          'The provider feature draft changed; reload before approval',
          'provider_feature_draft_conflict'
        );
      }
      const document = parseProviderFeatureControlDocument(draft.document);
      await assertApprovedAssetsReady(transaction, {
        connectionId: input.connectionId,
        featureKey: input.featureKey,
        providerFeatureExternalId: link.providerFeatureExternalId,
        document,
      });
      const existing = await transaction
        .select()
        .from(providerFeatureVersions)
        .where(
          and(
            eq(providerFeatureVersions.connectionId, input.connectionId),
            eq(providerFeatureVersions.featureKey, input.featureKey),
            eq(providerFeatureVersions.contentHash, draft.contentHash)
          )
        )
        .limit(1);
      if (existing[0]) return versionResult(existing[0]);
      const versions = await transaction
        .select({ version: providerFeatureVersions.version })
        .from(providerFeatureVersions)
        .where(
          and(
            eq(providerFeatureVersions.connectionId, input.connectionId),
            eq(providerFeatureVersions.featureKey, input.featureKey)
          )
        )
        .orderBy(desc(providerFeatureVersions.version))
        .limit(1);
      const now = new Date();
      const rows = await transaction
        .insert(providerFeatureVersions)
        .values({
          connectionId: input.connectionId,
          featureKey: input.featureKey,
          providerFeatureExternalId: link.providerFeatureExternalId,
          version: (versions[0]?.version ?? 0) + 1,
          schemaVersion: 1,
          document,
          contentHash: draft.contentHash,
          approvalReason: reason,
          approvedAt: now,
          approvedByUserId: input.userId,
        })
        .returning();
      const version = rows[0]!;
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: null,
        targetType: 'provider_feature_version',
        targetId: version.id,
        action: 'mcards.admin_feature_version_approved',
        requestId: input.requestId,
        afterMetadata: {
          connectionId: input.connectionId,
          featureKey: input.featureKey,
          providerFeatureId: link.providerFeatureExternalId,
          version: version.version,
          contentHash: version.contentHash,
          approvalReason: reason,
          containsGatedDistributionIntent: Boolean(
            document.distributionIntent
          ),
        },
      });
      return versionResult(version);
    }
  );
}

export async function loadPlatformAdminFeatureControl(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  assertFeatureKey(input.featureKey);
  const local = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const link = await loadFeatureLink(transaction, input);
      const connection = await resolveActiveProviderConnection(transaction, {
        connectionId: input.connectionId,
        operationKey: distributionOperations.adminFeature.key,
      });
      const [drafts, versions, assets, publications, commands] =
        await Promise.all([
          transaction
            .select()
            .from(providerFeatureDrafts)
            .where(
              and(
                eq(providerFeatureDrafts.connectionId, input.connectionId),
                eq(providerFeatureDrafts.featureKey, input.featureKey)
              )
            )
            .limit(1),
          transaction
            .select()
            .from(providerFeatureVersions)
            .where(
              and(
                eq(providerFeatureVersions.connectionId, input.connectionId),
                eq(providerFeatureVersions.featureKey, input.featureKey)
              )
            )
            .orderBy(desc(providerFeatureVersions.version))
            .limit(20),
          transaction
            .select()
            .from(providerFeatureAssets)
            .where(
              and(
                eq(providerFeatureAssets.connectionId, input.connectionId),
                eq(providerFeatureAssets.featureKey, input.featureKey)
              )
            )
            .orderBy(desc(providerFeatureAssets.createdAt))
            .limit(100),
          transaction
            .select()
            .from(providerFeaturePublications)
            .where(
              and(
                eq(providerFeaturePublications.connectionId, input.connectionId),
                eq(providerFeaturePublications.featureKey, input.featureKey)
              )
            )
            .limit(1),
          transaction
            .select()
            .from(providerCommandIntents)
            .where(
              and(
                eq(providerCommandIntents.scopeType, 'platform'),
                eq(providerCommandIntents.connectionId, input.connectionId),
                eq(
                  providerCommandIntents.aggregateExternalId,
                  link.providerFeatureExternalId
                )
              )
            )
            .orderBy(desc(providerCommandIntents.createdAt))
            .limit(100),
        ]);
      return {
        link,
        connection,
        draft: drafts[0] ?? null,
        versions,
        assets,
        publication: publications[0] ?? null,
        commands,
      };
    }
  );
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const [feature, banners, syndications, impact] = await Promise.all([
    ports.admin.read(distributionOperations.adminFeature, {
      connection: local.connection,
      correlationId: input.requestId,
      pathParameters: {
        feature_uuid: local.link.providerFeatureExternalId,
      },
    }),
    ports.admin.read(distributionOperations.adminBannerImages, {
      connection: local.connection,
      correlationId: input.requestId,
      pathParameters: {
        feature_uuid: local.link.providerFeatureExternalId,
      },
    }),
    ports.admin.read(distributionOperations.adminSyndications, {
      connection: local.connection,
      correlationId: input.requestId,
      pathParameters: {
        feature_uuid: local.link.providerFeatureExternalId,
      },
    }),
    loadAdminFeatureImpact(
      ports,
      local.connection,
      local.link.providerFeatureExternalId,
      input.requestId
    ),
  ]);
  assertProviderFeatureIdentity(
    feature.data.feature_uuid,
    local.link.providerFeatureExternalId
  );
  return {
    connectionId: input.connectionId,
    featureKey: input.featureKey,
    providerFeatureId: local.link.providerFeatureExternalId,
    provider: {
      feature: feature.data,
      bannerImages: banners.data.banner_images,
      syndications: syndications.data.syndications,
      evidence: [
        safeEvidence(feature.evidence),
        safeEvidence(banners.evidence),
        safeEvidence(syndications.evidence),
      ],
    },
    impact,
    draft: local.draft ? draftResult(local.draft) : null,
    approvedVersions: local.versions.map(versionResult),
    publication: local.publication
      ? {
          versionId: local.publication.versionId,
          commandId: local.publication.commandId,
          publishedAt: local.publication.publishedAt.toISOString(),
        }
      : null,
    assets: local.assets.map(providerFeatureAssetResult),
    commands: local.commands.map(commandResult),
    gates: {
      featureCreate: {
        enabled: false as const,
        decision: 'Tier C / provider uniqueness and lifecycle contract',
      },
      distributionMutation: {
        enabled: false as const,
        decision: 'D11 / provider mode vocabulary and selected-card behavior',
      },
      syndicationCreate: {
        enabled: false as const,
        decision: 'Tier C / duplicate and reconciliation contract',
      },
      assignmentModeMutation: {
        enabled: false as const,
        decision: 'D11 / provider assignment mode vocabulary',
      },
    },
  };
}

export async function loadAdminFeatureImpact(
  ports: MCardsProviderPorts,
  connection: ProviderConnection,
  providerFeatureId: string,
  requestId: string
) {
  const [marketers, syndications] = await Promise.all([
    readAllAdminMarketers(ports, connection, `${requestId}:impact:marketers`),
    ports.admin.read(distributionOperations.adminSyndications, {
      connection,
      correlationId: `${requestId}:impact:syndications`,
      pathParameters: { feature_uuid: providerFeatureId },
    }),
  ]);
  const allSyndications = syndications.data.syndications;
  const assignmentPages = await Promise.all(
    allSyndications.map((syndication) =>
      readAllImpactAssignments(
        ports,
        connection,
        providerFeatureId,
        syndication.syndication_uuid,
        `${requestId}:impact:${syndication.syndication_uuid}`
      )
    )
  );
  const assignmentTargets = assignmentPages
    .flatMap((page, index) =>
      page.assignments.map((assignment) => ({
        syndication: allSyndications[index]!,
        assignment,
      }))
    );
  const cardPages = await Promise.all(
    assignmentTargets.map(({ syndication, assignment }) =>
      ports.marketer.read(distributionOperations.assignmentCards, {
        connection,
        correlationId: `${requestId}:impact:${assignment.assignment_uuid}:cards`,
        pathParameters: {
          feature_uuid: providerFeatureId,
          syndication_uuid: syndication.syndication_uuid,
          assignment_uuid: assignment.assignment_uuid,
        },
      })
    )
  );
  const marketerById = new Map(
    marketers.marketers.map((marketer) => [
      marketer.uuid.toLowerCase(),
      marketer,
    ])
  );
  return {
    syndications: allSyndications.map((syndication, index) => ({
      syndicationId: syndication.syndication_uuid,
      businessId: syndication.business_uuid,
      businessName:
        syndication.business_name
        ?? marketerById.get(syndication.business_uuid.toLowerCase())?.name
        ?? null,
      status: syndication.status ?? null,
      assignmentMode: syndication.assignment_mode ?? null,
      assignmentCount:
        assignmentPages[index]?.assignments.length ?? 0,
    })),
    assignments: assignmentTargets.map(({ syndication, assignment }, index) => ({
      syndicationId: syndication.syndication_uuid,
      assignmentId: assignment.assignment_uuid,
      distributorId: assignment.distributor_uuid,
      distributorName: assignment.distributor_name ?? null,
      cardAssignmentMode: assignment.card_assignment_mode ?? null,
      cardCount: cardPages[index]?.data.cards.length ?? 0,
      cards:
        cardPages[index]?.data.cards.map((card) => ({
          cardId: card.distributor_card_uuid,
          name: card.distributor_card_name ?? null,
          status: card.status ?? null,
        })) ?? [],
    })),
    coverage: {
      complete: true,
      syndicationCount: allSyndications.length,
      assignmentCount: assignmentTargets.length,
      explanation:
        'All contracted Marketer reference and assignment pages were exhausted before impact was calculated.',
    },
    evidence: [
      ...marketers.evidence,
      safeEvidence(syndications.evidence),
      ...assignmentPages.flatMap(({ evidence }) => evidence),
      ...cardPages.map(({ evidence }) => safeEvidence(evidence)),
    ],
  };
}

async function readAllAdminMarketers(
  ports: MCardsProviderPorts,
  connection: ProviderConnection,
  requestId: string
) {
  const marketers = [];
  const evidence = [];
  let providerPage = 1;
  for (;;) {
    const response = await ports.admin.read(distributionOperations.adminMarketers, {
      connection,
      correlationId: `${requestId}:page:${providerPage}`,
      query: { page: providerPage, per_page: 100 },
    });
    marketers.push(...response.data.marketers);
    evidence.push(safeEvidence(response.evidence));
    if (marketers.length >= response.data.pagination.total_count) break;
    providerPage += 1;
    if (providerPage > 100) throw new ProviderCommandInvariantError(
      'Admin Marketer pagination exceeded the safety limit',
      'provider_pagination_limit'
    );
  }
  return { marketers, evidence };
}

async function readAllImpactAssignments(
  ports: MCardsProviderPorts,
  connection: ProviderConnection,
  featureId: string,
  syndicationId: string,
  requestId: string
) {
  const assignments = [];
  const evidence = [];
  let providerPage = 1;
  for (;;) {
    const response = await ports.marketer.read(
      distributionOperations.marketerAssignments,
      {
        connection,
        correlationId: `${requestId}:page:${providerPage}`,
        pathParameters: {
          feature_uuid: featureId,
          syndication_uuid: syndicationId,
        },
        query: { page: providerPage, per_page: 100 },
      }
    );
    assignments.push(...response.data.assignments);
    evidence.push(safeEvidence(response.evidence));
    if (assignments.length >= response.data.pagination.total_count) break;
    providerPage += 1;
    if (providerPage > 100) throw new ProviderCommandInvariantError(
      'Marketer assignment pagination exceeded the safety limit',
      'provider_pagination_limit'
    );
  }
  return { assignments, evidence };
}

async function loadFeatureLink(
  transaction: DatabaseTransaction,
  input: { connectionId: string; featureKey: string }
) {
  const rows = await transaction
    .select()
    .from(providerFeatureCatalogLinks)
    .where(
      and(
        eq(providerFeatureCatalogLinks.connectionId, input.connectionId),
        eq(providerFeatureCatalogLinks.featureKey, input.featureKey),
        eq(providerFeatureCatalogLinks.status, 'active')
      )
    )
    .limit(1);
  const link = rows[0];
  if (!link) {
    throw new ProviderCommandInvariantError(
      'An active platform-approved provider feature link is required',
      'provider_feature_link_required'
    );
  }
  await resolveActiveProviderConnection(transaction, {
    connectionId: input.connectionId,
    operationKey: mensaAdminOperations.patchFeature.key,
  });
  return link;
}

async function assertApprovedAssetsReady(
  transaction: DatabaseTransaction,
  input: {
    connectionId: string;
    featureKey: string;
    providerFeatureExternalId: string;
    document: ProviderFeatureControlDocument;
  }
) {
  const ids = [
    input.document.assets.displayIconAssetId,
    input.document.assets.secondaryDisplayIconAssetId,
    input.document.assets.featureCampaignImageAssetId,
    ...input.document.assets.bannerImageAssetIds,
  ].filter((value): value is string => Boolean(value));
  if (!ids.length) return;
  const rows = await transaction
    .select()
    .from(providerFeatureAssets)
    .where(
      and(
        inArray(providerFeatureAssets.id, ids),
        eq(providerFeatureAssets.connectionId, input.connectionId),
        eq(providerFeatureAssets.featureKey, input.featureKey),
        eq(
          providerFeatureAssets.providerFeatureExternalId,
          input.providerFeatureExternalId
        )
      )
    );
  if (
    rows.length !== ids.length
    || rows.some(
      ({ scanStatus, status }) =>
        scanStatus !== 'clean'
        || !['ready', 'failed', 'published'].includes(status)
    )
  ) {
    throw new ProviderCommandInvariantError(
      'Every approved provider feature asset must be clean and ready',
      'provider_feature_asset_not_ready'
    );
  }
}

function assertFeatureKey(featureKey: string) {
  if (!featureKeyPattern.test(featureKey)) {
    throw new ProviderCommandInvariantError(
      'The local provider feature key is invalid',
      'provider_feature_key_invalid'
    );
  }
}

export function assertProviderFeatureIdentity(
  actual: string,
  expected: string
) {
  if (actual.toLowerCase() !== expected.toLowerCase()) {
    throw new ProviderCommandInvariantError(
      'The provider returned a different feature identity',
      'provider_feature_identity_mismatch'
    );
  }
}

function safeEvidence(value: ProviderRequestEvidence) {
  return {
    operationKey: value.operationKey,
    connectionId: value.connectionId,
    correlationId: value.correlationId,
    providerRequestId: value.providerRequestId,
    lastAttemptAt: value.attemptedAt,
    lastSuccessAt: value.succeededAt,
    attempts: value.attempts,
  };
}

function draftResult(row: typeof providerFeatureDrafts.$inferSelect) {
  return {
    revision: row.revision,
    schemaVersion: row.schemaVersion,
    document: parseProviderFeatureControlDocument(row.document),
    contentHash: row.contentHash,
    updatedAt: row.updatedAt.toISOString(),
    updatedByUserId: row.updatedByUserId,
  };
}

function versionResult(row: typeof providerFeatureVersions.$inferSelect) {
  return {
    versionId: row.id,
    version: row.version,
    schemaVersion: row.schemaVersion,
    document: parseProviderFeatureControlDocument(row.document),
    contentHash: row.contentHash,
    approvalReason: row.approvalReason,
    approvedAt: row.approvedAt.toISOString(),
    approvedByUserId: row.approvedByUserId,
  };
}

export function providerFeatureAssetResult(
  row: typeof providerFeatureAssets.$inferSelect
) {
  return {
    assetId: row.id,
    purpose: row.purpose,
    fileName: row.originalFileName,
    contentType: row.contentType,
    byteSize: row.byteSize,
    width: row.width,
    height: row.height,
    contentHash: row.contentHash,
    scanStatus: row.scanStatus,
    status: row.status,
    providerResourceId: row.providerResourceExternalId,
    providerUrl: row.providerUrl,
    createdAt: row.createdAt.toISOString(),
    scannedAt: row.scannedAt?.toISOString() ?? null,
  };
}

export function commandResult(
  row: typeof providerCommandIntents.$inferSelect
) {
  return {
    commandId: row.id,
    commandKind: row.commandKind,
    operationKey: row.operationKey,
    status: row.status,
    reconciliationStatus: row.reconciliationStatus,
    dispatchCount: row.dispatchCount,
    errorCode: row.errorCode,
    providerRequestId:
      row.requestEvidence
      && typeof row.requestEvidence.providerRequestId === 'string'
        ? row.requestEvidence.providerRequestId
        : null,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
    reconciledAt: row.reconciledAt?.toISOString() ?? null,
  };
}
