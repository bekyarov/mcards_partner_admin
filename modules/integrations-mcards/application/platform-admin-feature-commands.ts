import { and, eq } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import {
  isServerFeatureEnabled,
  type ServerFeatureFlag,
} from '@/platform/config/feature-flags';
import { canonicalSha256 } from '@/platform/idempotency';
import {
  MCardsProviderError,
  type ProviderConnection,
  type ProviderRequestEvidence,
  type ProviderResponse,
  type ProviderWriteOperation,
} from '../domain/provider-adapter';
import {
  parseProviderFeatureControlDocument,
  type AdminFeaturePatch,
  type ProviderFeatureSyndicationIntent,
} from '../domain/provider-feature-control';
import { ProviderCommandInvariantError } from '../domain/provider-command';
import {
  providerCommandIntents,
  providerFeatureCatalogLinks,
  providerFeatureProjections,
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
import {
  assertProviderFeatureIdentity,
  commandResult,
  loadAdminFeatureImpact,
} from './platform-admin-feature-control';

const adminFeatureFlag =
  'mcards.commands.admin_feature_update' as const satisfies ServerFeatureFlag;
const adminDistributionFlag =
  'mcards.commands.admin_distribution' as const satisfies ServerFeatureFlag;
const adminSyndicationFlag =
  'mcards.commands.admin_syndications' as const satisfies ServerFeatureFlag;

type Dependencies = {
  ports?: MCardsProviderPorts;
  flagEnabled?: (flag: ServerFeatureFlag) => boolean;
};

type FeatureAuthority = {
  connection: ProviderConnection;
  connectionId: string;
  featureKey: string;
  providerFeatureId: string;
  versionId: string;
  version: number;
  contentHash: string;
  document: ReturnType<typeof parseProviderFeatureControlDocument>;
};

export async function publishPlatformAdminFeaturePatch(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    versionId: string;
    idempotencyKey: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  assertAdminFeatureFlag(dependencies, adminFeatureFlag);
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const authority = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    ({ transaction }) => loadFeatureAuthority(transaction, input)
  );
  if (!Object.keys(authority.document.patch).length) {
    throw new ProviderCommandInvariantError(
      'The approved version has no publishable feature patch',
      'provider_feature_patch_empty'
    );
  }
  const inputHash = await canonicalSha256({
    connectionId: input.connectionId,
    featureKey: input.featureKey,
    providerFeatureId: authority.providerFeatureId,
    versionId: authority.versionId,
    contentHash: authority.contentHash,
    patch: authority.document.patch,
  });
  const replay = await loadPlatformCommandReplay(database, {
    userId: input.userId,
    operationKey: mensaAdminOperations.patchFeature.key,
    idempotencyKey: input.idempotencyKey,
    inputHash,
    requestId: input.requestId,
  });
  if (replay) return commandResult(replay);
  const [preflight, impact] = await Promise.all([
    ports.admin.read(distributionOperations.adminFeature, {
      connection: authority.connection,
      correlationId: `${input.requestId}:preflight`,
      pathParameters: { feature_uuid: authority.providerFeatureId },
    }),
    loadAdminFeatureImpact(
      ports,
      authority.connection,
      authority.providerFeatureId,
      `${input.requestId}:preflight`
    ),
  ]);
  assertProviderFeatureIdentity(
    preflight.data.feature_uuid,
    authority.providerFeatureId
  );
  const noop = featurePatchMatches(
    authority.document.patch,
    preflight.data
  );
  const prepared = await persistPlatformFeatureCommand(database, {
    ...input,
    authority,
    operation: mensaAdminOperations.patchFeature,
    commandKind: 'admin_feature_update',
    flagKey: adminFeatureFlag,
    inputHash,
    safeInput: {
      version: authority.version,
      patch: authority.document.patch,
      currentFeature: preflight.data,
      impact: impactSummary(impact),
    },
    noop,
  });
  if (prepared.replay || noop) return commandResult(prepared.command);

  let writeResult: ProviderResponse<{
    feature: Record<string, unknown> & { feature_uuid: string };
  }> | null = null;
  let writeError: MCardsProviderError | null = null;
  try {
    writeResult = await ports.admin.write(
      mensaAdminOperations.patchFeature,
      {
        connection: authority.connection,
        correlationId: input.requestId,
        pathParameters: { feature_uuid: authority.providerFeatureId },
        request: authority.document.patch,
      }
    );
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    writeError = error;
  }
  let readback: ProviderResponse<
    Record<string, unknown> & { feature_uuid: string }
  > | null = null;
  let readbackError: MCardsProviderError | null = null;
  if (!writeError || !isDefiniteWriteFailure(writeError)) {
    try {
      readback = await ports.admin.read(
        distributionOperations.adminFeature,
        {
          connection: authority.connection,
          correlationId: `${input.requestId}:readback`,
          pathParameters: { feature_uuid: authority.providerFeatureId },
        }
      );
    } catch (error) {
      if (!(error instanceof MCardsProviderError)) throw error;
      readbackError = error;
    }
  }
  return finalizePlatformFeatureCommand(database, {
    ...input,
    authority,
    commandId: prepared.command.id,
    desiredMatches: (value) =>
      featurePatchMatches(authority.document.patch, value),
    writeResult,
    writeError,
    readback,
    readbackError,
    publishVersionOnMatch: true,
  });
}

export async function publishPlatformAdminFeatureDistribution(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    versionId: string;
    idempotencyKey: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  assertAdminFeatureFlag(dependencies, adminDistributionFlag);
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const authority = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    ({ transaction }) => loadFeatureAuthority(transaction, input)
  );
  const intent = authority.document.distributionIntent;
  if (!intent) {
    throw new ProviderCommandInvariantError(
      'The approved version has no distribution intent',
      'provider_feature_distribution_not_approved'
    );
  }
  const request = {
    distribution_mode: intent.distributionMode,
    marketer_assignment_mode: intent.marketerAssignmentMode,
  };
  const inputHash = await canonicalSha256({
    connectionId: input.connectionId,
    providerFeatureId: authority.providerFeatureId,
    versionId: authority.versionId,
    contentHash: authority.contentHash,
    request,
  });
  const replay = await loadPlatformCommandReplay(database, {
    userId: input.userId,
    operationKey: mensaAdminOperations.updateDistribution.key,
    idempotencyKey: input.idempotencyKey,
    inputHash,
    requestId: input.requestId,
  });
  if (replay) return commandResult(replay);
  const [preflight, impact] = await Promise.all([
    ports.admin.read(distributionOperations.adminFeature, {
      connection: authority.connection,
      correlationId: `${input.requestId}:preflight`,
      pathParameters: { feature_uuid: authority.providerFeatureId },
    }),
    loadAdminFeatureImpact(
      ports,
      authority.connection,
      authority.providerFeatureId,
      `${input.requestId}:preflight`
    ),
  ]);
  const matches = (value: Record<string, unknown>) =>
    value.distribution_mode === request.distribution_mode &&
    value.marketer_assignment_mode === request.marketer_assignment_mode;
  const noop = matches(preflight.data);
  const prepared = await persistPlatformFeatureCommand(database, {
    ...input,
    authority,
    operation: mensaAdminOperations.updateDistribution,
    commandKind: 'admin_feature_distribution_update',
    flagKey: adminDistributionFlag,
    inputHash,
    safeInput: {
      version: authority.version,
      distributionIntent: intent,
      currentFeature: preflight.data,
      impact: impactSummary(impact),
    },
    noop,
  });
  if (prepared.replay || noop) return commandResult(prepared.command);

  let writeResult: ProviderResponse<unknown> | null = null;
  let writeError: MCardsProviderError | null = null;
  try {
    writeResult = await ports.admin.write(
      mensaAdminOperations.updateDistribution,
      {
        connection: authority.connection,
        correlationId: input.requestId,
        pathParameters: { feature_uuid: authority.providerFeatureId },
        request,
      }
    );
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    writeError = error;
  }
  let readback: ProviderResponse<Record<string, unknown>> | null = null;
  let readbackError: MCardsProviderError | null = null;
  if (!writeError || !isDefiniteWriteFailure(writeError)) {
    try {
      readback = await ports.admin.read(distributionOperations.adminFeature, {
        connection: authority.connection,
        correlationId: `${input.requestId}:readback`,
        pathParameters: { feature_uuid: authority.providerFeatureId },
      });
    } catch (error) {
      if (!(error instanceof MCardsProviderError)) throw error;
      readbackError = error;
    }
  }
  return finalizePlatformFeatureCommand(database, {
    ...input,
    authority,
    commandId: prepared.command.id,
    desiredMatches: matches,
    writeResult,
    writeError,
    readback,
    readbackError,
    publishVersionOnMatch: false,
  });
}

export async function executePlatformAdminSyndicationCommand(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    versionId: string;
    syndicationId: string;
    idempotencyKey: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  assertAdminFeatureFlag(dependencies, adminSyndicationFlag);
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const authority = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    ({ transaction }) => loadFeatureAuthority(transaction, input)
  );
  const intent = authority.document.syndicationIntents.find(
    ({ syndicationId }) =>
      syndicationId.toLowerCase() === input.syndicationId.toLowerCase()
  );
  if (!intent) {
    throw new ProviderCommandInvariantError(
      'The approved version does not contain this syndication intent',
      'provider_feature_syndication_not_approved'
    );
  }
  const operation =
    intent.action === 'remove'
      ? mensaAdminOperations.removeSyndication
      : mensaAdminOperations.updateSyndication;
  const commandKind =
    intent.action === 'remove'
      ? ('admin_feature_syndication_remove' as const)
      : ('admin_feature_syndication_update' as const);
  const inputHash = await canonicalSha256({
    connectionId: input.connectionId,
    providerFeatureId: authority.providerFeatureId,
    versionId: authority.versionId,
    contentHash: authority.contentHash,
    intent,
  });
  const replay = await loadPlatformCommandReplay(database, {
    userId: input.userId,
    operationKey: operation.key,
    idempotencyKey: input.idempotencyKey,
    inputHash,
    requestId: input.requestId,
  });
  if (replay) return commandResult(replay);
  const [preflight, impact] = await Promise.all([
    ports.admin.read(distributionOperations.adminSyndications, {
      connection: authority.connection,
      correlationId: `${input.requestId}:preflight`,
      pathParameters: { feature_uuid: authority.providerFeatureId },
    }),
    loadAdminFeatureImpact(
      ports,
      authority.connection,
      authority.providerFeatureId,
      `${input.requestId}:preflight`
    ),
  ]);
  const current = preflight.data.syndications.find(
    ({ syndication_uuid }) =>
      syndication_uuid.toLowerCase() === input.syndicationId.toLowerCase()
  );
  const noop =
    intent.action === 'remove'
      ? !current
      : Boolean(current && syndicationIntentMatches(intent, current));
  if (intent.action === 'update' && !current) {
    throw new ProviderCommandInvariantError(
      'The approved syndication no longer exists at the provider',
      'provider_feature_syndication_missing'
    );
  }
  const prepared = await persistPlatformFeatureCommand(database, {
    ...input,
    authority,
    operation,
    commandKind,
    flagKey: adminSyndicationFlag,
    inputHash,
    safeInput: {
      version: authority.version,
      syndicationIntent: intent,
      currentSyndication: current ?? null,
      impact: impactSummary(impact),
    },
    noop,
  });
  if (prepared.replay || noop) return commandResult(prepared.command);

  let writeResult: ProviderResponse<unknown> | null = null;
  let writeError: MCardsProviderError | null = null;
  try {
    writeResult =
      intent.action === 'remove'
        ? await ports.admin.write(
            mensaAdminOperations.removeSyndication,
            {
              connection: authority.connection,
              correlationId: input.requestId,
              pathParameters: {
                feature_uuid: authority.providerFeatureId,
                syndication_uuid: input.syndicationId,
              },
              request: {},
            }
          )
        : await ports.admin.write(
            mensaAdminOperations.updateSyndication,
            {
              connection: authority.connection,
              correlationId: input.requestId,
              pathParameters: {
                feature_uuid: authority.providerFeatureId,
                syndication_uuid: input.syndicationId,
              },
              request: {
                ...(intent.status ? { status: intent.status } : {}),
                ...(intent.assignmentMode
                  ? { assignment_mode: intent.assignmentMode }
                  : {}),
              },
            }
          );
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    writeError = error;
  }
  let readback: ProviderResponse<{
    syndications: Array<Record<string, unknown> & {
      syndication_uuid: string;
    }>;
  }> | null = null;
  let readbackError: MCardsProviderError | null = null;
  if (!writeError || !isDefiniteWriteFailure(writeError)) {
    try {
      readback = await ports.admin.read(
        distributionOperations.adminSyndications,
        {
          connection: authority.connection,
          correlationId: `${input.requestId}:readback`,
          pathParameters: { feature_uuid: authority.providerFeatureId },
        }
      );
    } catch (error) {
      if (!(error instanceof MCardsProviderError)) throw error;
      readbackError = error;
    }
  }
  return finalizePlatformFeatureCommand(database, {
    ...input,
    authority,
    commandId: prepared.command.id,
    desiredMatches: (value) => {
      const values = Array.isArray(value.syndications)
        ? (value.syndications as Array<
            Record<string, unknown> & { syndication_uuid: string }
          >)
        : [];
      const result = values.find(
        ({ syndication_uuid }) =>
          syndication_uuid.toLowerCase() === input.syndicationId.toLowerCase()
      );
      return intent.action === 'remove'
        ? !result
        : Boolean(result && syndicationIntentMatches(intent, result));
    },
    writeResult,
    writeError,
    readback,
    readbackError,
    publishVersionOnMatch: false,
  });
}

export async function removePlatformAdminFeatureBanner(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    versionId: string;
    bannerImageId: string;
    idempotencyKey: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  assertAdminFeatureFlag(dependencies, adminFeatureFlag);
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const authority = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    ({ transaction }) => loadFeatureAuthority(transaction, input)
  );
  if (
    !authority.document.assets.bannerImageRemovalIds.some(
      (bannerImageId) =>
        bannerImageId.toLowerCase() === input.bannerImageId.toLowerCase()
    )
  ) {
    throw new ProviderCommandInvariantError(
      'The approved version does not authorize this banner removal',
      'provider_feature_banner_removal_not_approved'
    );
  }
  const inputHash = await canonicalSha256({
    connectionId: input.connectionId,
    providerFeatureId: authority.providerFeatureId,
    versionId: authority.versionId,
    contentHash: authority.contentHash,
    bannerImageId: input.bannerImageId.toLowerCase(),
  });
  const replay = await loadPlatformCommandReplay(database, {
    userId: input.userId,
    operationKey: mensaAdminOperations.removeBannerImage.key,
    idempotencyKey: input.idempotencyKey,
    inputHash,
    requestId: input.requestId,
  });
  if (replay) return commandResult(replay);
  const [preflight, impact] = await Promise.all([
    ports.admin.read(distributionOperations.adminBannerImages, {
      connection: authority.connection,
      correlationId: `${input.requestId}:preflight`,
      pathParameters: { feature_uuid: authority.providerFeatureId },
    }),
    loadAdminFeatureImpact(
      ports,
      authority.connection,
      authority.providerFeatureId,
      `${input.requestId}:preflight`
    ),
  ]);
  const current = preflight.data.banner_images.find(
    ({ uuid }) => uuid.toLowerCase() === input.bannerImageId.toLowerCase()
  );
  const prepared = await persistPlatformFeatureCommand(database, {
    ...input,
    authority,
    operation: mensaAdminOperations.removeBannerImage,
    commandKind: 'admin_feature_asset_remove',
    flagKey: adminFeatureFlag,
    inputHash,
    safeInput: {
      version: authority.version,
      bannerImageId: input.bannerImageId,
      currentBanner: current ?? null,
      impact: impactSummary(impact),
    },
    noop: !current,
  });
  if (prepared.replay || !current) return commandResult(prepared.command);

  let writeResult: ProviderResponse<null> | null = null;
  let writeError: MCardsProviderError | null = null;
  try {
    writeResult = await ports.admin.write(
      mensaAdminOperations.removeBannerImage,
      {
        connection: authority.connection,
        correlationId: input.requestId,
        pathParameters: {
          feature_uuid: authority.providerFeatureId,
          banner_image_uuid: input.bannerImageId,
        },
        request: {},
      }
    );
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    writeError = error;
  }
  let readback: ProviderResponse<{
    banner_images: Array<Record<string, unknown> & { uuid: string }>;
  }> | null = null;
  let readbackError: MCardsProviderError | null = null;
  if (!writeError || !isDefiniteWriteFailure(writeError)) {
    try {
      readback = await ports.admin.read(
        distributionOperations.adminBannerImages,
        {
          connection: authority.connection,
          correlationId: `${input.requestId}:readback`,
          pathParameters: { feature_uuid: authority.providerFeatureId },
        }
      );
    } catch (error) {
      if (!(error instanceof MCardsProviderError)) throw error;
      readbackError = error;
    }
  }
  return finalizePlatformFeatureCommand(database, {
    ...input,
    authority,
    commandId: prepared.command.id,
    desiredMatches: (value) => {
      const banners = Array.isArray(value.banner_images)
        ? (value.banner_images as Array<{ uuid?: unknown }>)
        : [];
      return !banners.some(
        ({ uuid }) =>
          typeof uuid === 'string'
          && uuid.toLowerCase() === input.bannerImageId.toLowerCase()
      );
    },
    writeResult,
    writeError,
    readback,
    readbackError,
    publishVersionOnMatch: false,
  });
}

async function loadPlatformCommandReplay(
  database: Database,
  input: {
    userId: string;
    operationKey: string;
    idempotencyKey: string;
    inputHash: string;
    requestId: string;
  }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const rows = await transaction
        .select()
        .from(providerCommandIntents)
        .where(
          and(
            eq(providerCommandIntents.createdByUserId, input.userId),
            eq(providerCommandIntents.operationKey, input.operationKey),
            eq(providerCommandIntents.idempotencyKey, input.idempotencyKey)
          )
        )
        .limit(1);
      if (!rows[0]) return null;
      if (rows[0].inputHash !== input.inputHash) {
        throw new ProviderCommandInvariantError(
          'The idempotency key is bound to different Admin feature intent',
          'provider_command_idempotency_conflict'
        );
      }
      return rows[0];
    }
  );
}

async function loadFeatureAuthority(
  transaction: DatabaseTransaction,
  input: {
    connectionId: string;
    featureKey: string;
    versionId: string;
  }
): Promise<FeatureAuthority> {
  const rows = await transaction
    .select({
      versionId: providerFeatureVersions.id,
      version: providerFeatureVersions.version,
      contentHash: providerFeatureVersions.contentHash,
      document: providerFeatureVersions.document,
      providerFeatureId: providerFeatureVersions.providerFeatureExternalId,
      linkProviderFeatureId:
        providerFeatureCatalogLinks.providerFeatureExternalId,
      linkStatus: providerFeatureCatalogLinks.status,
    })
    .from(providerFeatureVersions)
    .innerJoin(
      providerFeatureCatalogLinks,
      and(
        eq(
          providerFeatureCatalogLinks.connectionId,
          providerFeatureVersions.connectionId
        ),
        eq(
          providerFeatureCatalogLinks.featureKey,
          providerFeatureVersions.featureKey
        )
      )
    )
    .where(
      and(
        eq(providerFeatureVersions.id, input.versionId),
        eq(providerFeatureVersions.connectionId, input.connectionId),
        eq(providerFeatureVersions.featureKey, input.featureKey)
      )
    )
    .limit(1);
  const row = rows[0];
  if (
    !row
    || row.linkStatus !== 'active'
    || row.providerFeatureId !== row.linkProviderFeatureId
  ) {
    throw new ProviderCommandInvariantError(
      'The approved provider feature authority is unavailable',
      'provider_feature_version_unavailable'
    );
  }
  const connection = await resolveActiveProviderConnection(transaction, {
    connectionId: input.connectionId,
    operationKey: mensaAdminOperations.patchFeature.key,
  });
  return {
    connection,
    connectionId: input.connectionId,
    featureKey: input.featureKey,
    providerFeatureId: row.providerFeatureId,
    versionId: row.versionId,
    version: row.version,
    contentHash: row.contentHash,
    document: parseProviderFeatureControlDocument(row.document),
  };
}

async function persistPlatformFeatureCommand(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    idempotencyKey: string;
    requestId: string;
    authority: FeatureAuthority;
    operation: ProviderWriteOperation<unknown, unknown>;
    commandKind:
      | 'admin_feature_update'
      | 'admin_feature_asset_remove'
      | 'admin_feature_distribution_update'
      | 'admin_feature_syndication_update'
      | 'admin_feature_syndication_remove';
    flagKey: ServerFeatureFlag;
    inputHash: string;
    safeInput: Record<string, unknown>;
    noop: boolean;
  }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const existing = await transaction
        .select()
        .from(providerCommandIntents)
        .where(
          and(
            eq(providerCommandIntents.createdByUserId, input.userId),
            eq(providerCommandIntents.operationKey, input.operation.key),
            eq(providerCommandIntents.idempotencyKey, input.idempotencyKey)
          )
        )
        .limit(1);
      if (existing[0]) {
        if (existing[0].inputHash !== input.inputHash) {
          throw new ProviderCommandInvariantError(
            'The idempotency key is bound to different Admin feature intent',
            'provider_command_idempotency_conflict'
          );
        }
        return { replay: true as const, command: existing[0] };
      }
      const now = new Date();
      const status = input.noop ? ('reconciled' as const) : ('dispatching' as const);
      const rows = await transaction
        .insert(providerCommandIntents)
        .values({
          scopeType: 'platform',
          distributorOrganizationId: null,
          configurationVersionId: null,
          providerFeatureVersionId: input.authority.versionId,
          commandKind: input.commandKind,
          operationKey: input.operation.key,
          flagKey: input.flagKey,
          aggregateType: 'admin_feature',
          aggregateExternalId: input.authority.providerFeatureId,
          idempotencyKey: input.idempotencyKey,
          inputHash: input.inputHash,
          safeInput: input.safeInput,
          status,
          mappingSetId: null,
          connectionId: input.connectionId,
          dispatchCount: input.noop ? 0 : 1,
          reconciliationStatus: input.noop ? 'matched' : 'pending',
          safeReadback: input.noop ? input.safeInput : null,
          createdAt: now,
          createdByUserId: input.userId,
          dispatchedAt: input.noop ? null : now,
          completedAt: input.noop ? now : null,
          reconciledAt: input.noop ? now : null,
          updatedAt: now,
        })
        .returning();
      const command = rows[0]!;
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: null,
        targetType: 'provider_command',
        targetId: command.id,
        action: input.noop
          ? 'mcards.admin_feature_command_noop'
          : 'mcards.admin_feature_command_dispatched',
        requestId: input.requestId,
        afterMetadata: {
          connectionId: input.connectionId,
          featureKey: input.featureKey,
          providerFeatureId: input.authority.providerFeatureId,
          versionId: input.authority.versionId,
          operationKey: input.operation.key,
          inputHash: input.inputHash,
          dispatchCount: command.dispatchCount,
        },
      });
      return { replay: false as const, command };
    }
  );
}

async function finalizePlatformFeatureCommand(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    requestId: string;
    commandId: string;
    authority: FeatureAuthority;
    desiredMatches: (value: Record<string, unknown>) => boolean;
    writeResult: ProviderResponse<unknown> | null;
    writeError: MCardsProviderError | null;
    readback: ProviderResponse<Record<string, unknown>> | null;
    readbackError: MCardsProviderError | null;
    publishVersionOnMatch: boolean;
  }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const rows = await transaction
        .select()
        .from(providerCommandIntents)
        .where(
          and(
            eq(providerCommandIntents.id, input.commandId),
            eq(providerCommandIntents.scopeType, 'platform'),
            eq(providerCommandIntents.connectionId, input.connectionId)
          )
        )
        .limit(1)
        .for('update');
      const command = rows[0];
      if (!command) {
        throw new ProviderCommandInvariantError(
          'Provider command was not found',
          'provider_command_not_found'
        );
      }
      if (command.status !== 'dispatching') return commandResult(command);
      const completedAt = new Date();
      const definiteFailure =
        input.writeError && isDefiniteWriteFailure(input.writeError);
      const matched = input.readback
        ? input.desiredMatches(input.readback.data)
        : false;
      const status = input.writeError
        ? definiteFailure
          ? ('failed' as const)
          : matched
            ? ('reconciled' as const)
            : ('ambiguous' as const)
        : ('succeeded' as const);
      const reconciliationStatus = input.writeError
        ? definiteFailure
          ? ('not_started' as const)
          : matched
            ? ('matched' as const)
            : input.readback
              ? ('divergent' as const)
              : ('manual_required' as const)
        : input.readbackError
          ? ('manual_required' as const)
          : matched
            ? ('matched' as const)
            : ('divergent' as const);
      await transaction
        .update(providerCommandIntents)
        .set({
          status,
          providerResponseHash: input.writeResult
            ? await canonicalSha256(input.writeResult.data)
            : null,
          safeProviderResult:
            (input.writeResult?.data as Record<string, unknown> | undefined)
            ?? null,
          errorCode:
            input.writeError?.code ?? input.readbackError?.code ?? null,
          requestEvidence:
            input.writeResult?.evidence
            ?? input.writeError?.evidence
            ?? null,
          reconciliationStatus,
          safeReadback: input.readback
            ? {
                data: input.readback.data,
                evidence: safeEvidence(input.readback.evidence),
              }
            : null,
          completedAt,
          reconciledAt: matched ? completedAt : null,
          updatedAt: completedAt,
        })
        .where(eq(providerCommandIntents.id, command.id));
      if (input.readback) {
        await transaction
          .insert(providerFeatureProjections)
          .values({
            connectionId: input.connectionId,
            featureKey: input.featureKey,
            providerFeatureExternalId: input.authority.providerFeatureId,
            safeProviderState: input.readback.data,
            requestEvidence: safeEvidence(input.readback.evidence),
            observedAt: completedAt,
            lastCommandId: command.id,
          })
          .onConflictDoUpdate({
            target: [
              providerFeatureProjections.connectionId,
              providerFeatureProjections.featureKey,
            ],
            set: {
              safeProviderState: input.readback.data,
              requestEvidence: safeEvidence(input.readback.evidence),
              observedAt: completedAt,
              lastCommandId: command.id,
            },
          });
      }
      if (matched && input.publishVersionOnMatch) {
        await transaction
          .insert(providerFeaturePublications)
          .values({
            connectionId: input.connectionId,
            featureKey: input.featureKey,
            versionId: input.authority.versionId,
            commandId: command.id,
            publishedAt: completedAt,
            publishedByUserId: input.userId,
          })
          .onConflictDoUpdate({
            target: [
              providerFeaturePublications.connectionId,
              providerFeaturePublications.featureKey,
            ],
            set: {
              versionId: input.authority.versionId,
              commandId: command.id,
              publishedAt: completedAt,
              publishedByUserId: input.userId,
            },
          });
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: null,
        targetType: 'provider_command',
        targetId: command.id,
        action: `mcards.admin_feature_${status}`,
        requestId: input.requestId,
        afterMetadata: {
          connectionId: input.connectionId,
          featureKey: input.featureKey,
          providerFeatureId: input.authority.providerFeatureId,
          versionId: input.authority.versionId,
          operationKey: command.operationKey,
          status,
          reconciliationStatus,
          providerRequestId:
            input.writeResult?.evidence.providerRequestId
            ?? input.writeError?.evidence.providerRequestId
            ?? null,
        },
      });
      const updated = await transaction
        .select()
        .from(providerCommandIntents)
        .where(eq(providerCommandIntents.id, command.id))
        .limit(1);
      return commandResult(updated[0]!);
    }
  );
}

function assertAdminFeatureFlag(
  dependencies: Dependencies,
  flag: ServerFeatureFlag
) {
  const enabled =
    dependencies.flagEnabled?.(flag)
    ?? isServerFeatureEnabled(flag);
  if (!enabled) {
    throw new ProviderCommandInvariantError(
      'Admin feature commands are disabled',
      'provider_command_disabled'
    );
  }
}

function featurePatchMatches(
  patch: AdminFeaturePatch,
  provider: Record<string, unknown>
) {
  return Object.entries(patch).every(([key, expected]) => {
    const actual = provider[key];
    if (
      key === 'include_fm_token'
      && typeof expected === 'boolean'
      && typeof actual === 'string'
    ) {
      return actual.toLowerCase() === String(expected);
    }
    return actual === expected;
  });
}

function syndicationIntentMatches(
  intent: ProviderFeatureSyndicationIntent,
  provider: Record<string, unknown>
) {
  if (intent.action !== 'update') return false;
  return (
    (intent.status === undefined || provider.status === intent.status)
    && (
      intent.assignmentMode === undefined
      || provider.assignment_mode === intent.assignmentMode
    )
  );
}

function impactSummary(
  impact: Awaited<ReturnType<typeof loadAdminFeatureImpact>>
) {
  return {
    syndicationCount: impact.syndications.length,
    assignmentCount: impact.assignments.length,
    cardCount: impact.assignments.reduce(
      (total, assignment) => total + assignment.cardCount,
      0
    ),
    coverage: impact.coverage,
  };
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

function isDefiniteWriteFailure(error: MCardsProviderError) {
  return [
    'operation_unavailable',
    'connection_unavailable',
    'mapping_unavailable',
    'mapping_connection_mismatch',
    'host_not_allowed',
    'credential_unavailable',
    'provider_authentication',
    'provider_authorization',
    'provider_not_found',
  ].includes(error.code);
}
