import { createHash, randomUUID } from 'node:crypto';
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
import { validateProviderFeatureAsset } from '../domain/configuration-asset';
import {
  MCardsProviderError,
  type ProviderConnection,
  type ProviderRequestEvidence,
  type ProviderResponse,
} from '../domain/provider-adapter';
import { parseProviderFeatureControlDocument } from '../domain/provider-feature-control';
import {
  providerFeatureAssetPurposes,
  ProviderCommandInvariantError,
  type ProviderFeatureAssetPurpose,
} from '../domain/provider-command';
import {
  providerCommandIntents,
  providerFeatureAssets,
  providerFeatureCatalogLinks,
  providerFeatureVersions,
} from '../infrastructure/db/schema';
import { distributionOperations } from '../infrastructure/http/distribution-operations';
import { mensaAdminOperations } from '../infrastructure/http/mensa-admin-operations';
import {
  createMCardsProviderPorts,
  type MCardsProviderPorts,
} from '../infrastructure/http/provider-ports';
import { createHttpConfigurationAssetScanner } from '../infrastructure/scanning/http-asset-scanner';
import { createSupabaseConfigurationAssetStorage } from '../infrastructure/storage/supabase-configuration-assets';
import { resolveActiveProviderConnection } from './connection-resolution';
import type {
  ConfigurationAssetScannerPort,
  ConfigurationAssetStoragePort,
} from './ports/configuration-asset-port';
import {
  assertProviderFeatureIdentity,
  commandResult,
  providerFeatureAssetResult,
} from './platform-admin-feature-control';

const adminFeatureFlag =
  'mcards.commands.admin_feature_update' as const satisfies ServerFeatureFlag;

type Dependencies = {
  storage?: ConfigurationAssetStoragePort;
  scanner?: ConfigurationAssetScannerPort;
  ports?: MCardsProviderPorts;
  flagEnabled?: (flag: ServerFeatureFlag) => boolean;
};

type AssetAuthority = {
  connection: ProviderConnection;
  featureKey: string;
  providerFeatureId: string;
  versionId: string;
  version: number;
  contentHash: string;
  asset: typeof providerFeatureAssets.$inferSelect;
};

export async function stagePlatformAdminFeatureAsset(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    purpose: ProviderFeatureAssetPurpose;
    fileName: string;
    contentType: string;
    bytes: Uint8Array;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  assertAdminFeatureFlag(dependencies);
  if (!providerFeatureAssetPurposes.includes(input.purpose)) {
    throw new ProviderCommandInvariantError(
      'Provider feature asset purpose is invalid',
      'provider_feature_asset_invalid'
    );
  }
  const link = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const link = await loadActiveLink(transaction, input);
      await resolveActiveProviderConnection(transaction, {
        connectionId: input.connectionId,
        operationKey: mensaAdminOperations.uploadDisplayIcon.key,
      });
      return link;
    }
  );
  const validated = await validateProviderFeatureAsset(input);
  const assetId = randomUUID();
  const objectKey = [
    'provider-features',
    input.connectionId,
    input.featureKey,
    assetId,
    `${validated.contentHash}.${validated.extension}`,
  ].join('/');
  const storage =
    dependencies.storage ?? createSupabaseConfigurationAssetStorage();
  await storage.putPrivate({
    objectKey,
    bytes: input.bytes,
    contentType: validated.contentType,
  });
  try {
    await withAuthorizedPlatformRequest(
      database,
      {
        userId: input.userId,
        permissionKey: 'platform.integrations.manage',
        requestId: input.requestId,
      },
      async ({ transaction, decision }) => {
        const now = new Date();
        await transaction.insert(providerFeatureAssets).values({
          id: assetId,
          connectionId: input.connectionId,
          featureKey: input.featureKey,
          providerFeatureExternalId: link.providerFeatureExternalId,
          purpose: input.purpose,
          objectKey,
          originalFileName: validated.fileName,
          contentType: validated.contentType,
          byteSize: validated.byteSize,
          width: validated.width,
          height: validated.height,
          contentHash: validated.contentHash,
          scanStatus: 'pending',
          status: 'staged',
          createdAt: now,
          createdByUserId: input.userId,
          updatedAt: now,
          updatedByUserId: input.userId,
        });
        await appendAuditEvent(transaction, {
          ...auditActorFromAuthorization(input.userId, decision),
          selectedOrganizationId: null,
          targetType: 'provider_feature_asset',
          targetId: assetId,
          action: 'mcards.admin_feature_asset_staged',
          requestId: input.requestId,
          afterMetadata: {
            connectionId: input.connectionId,
            featureKey: input.featureKey,
            providerFeatureId: link.providerFeatureExternalId,
            purpose: input.purpose,
            contentType: validated.contentType,
            byteSize: validated.byteSize,
            width: validated.width,
            height: validated.height,
            contentHash: validated.contentHash,
          },
        });
      }
    );
  } catch (error) {
    await storage.removePrivate(objectKey).catch(() => undefined);
    throw error;
  }
  return scanPlatformAdminFeatureAsset(
    database,
    {
      userId: input.userId,
      connectionId: input.connectionId,
      featureKey: input.featureKey,
      assetId,
      requestId: `${input.requestId}:scan`,
    },
    { ...dependencies, storage }
  );
}

export async function scanPlatformAdminFeatureAsset(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    assetId: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  assertAdminFeatureFlag(dependencies);
  const asset = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const rows = await transaction
        .select()
        .from(providerFeatureAssets)
        .where(
          and(
            eq(providerFeatureAssets.id, input.assetId),
            eq(providerFeatureAssets.connectionId, input.connectionId),
            eq(providerFeatureAssets.featureKey, input.featureKey)
          )
        )
        .limit(1);
      const asset = rows[0];
      if (!asset) notFound();
      if (asset.scanStatus === 'clean' && asset.status === 'ready') return asset;
      if (asset.scanStatus === 'rejected') {
        throw new ProviderCommandInvariantError(
          'Rejected provider feature assets cannot be rescanned',
          'provider_feature_asset_rejected'
        );
      }
      if (!['staged', 'failed'].includes(asset.status)) {
        throw new ProviderCommandInvariantError(
          'Provider feature asset is not eligible for scanning',
          'provider_feature_asset_state_conflict'
        );
      }
      return asset;
    }
  );
  const storage =
    dependencies.storage ?? createSupabaseConfigurationAssetStorage();
  const scanner =
    dependencies.scanner ?? createHttpConfigurationAssetScanner();
  const bytes = await storage.getPrivate(asset.objectKey);
  const contentHash = createHash('sha256').update(bytes).digest('hex');
  if (contentHash !== asset.contentHash || bytes.byteLength !== asset.byteSize) {
    throw new ProviderCommandInvariantError(
      'Private provider feature asset bytes no longer match metadata',
      'provider_feature_asset_integrity_failed'
    );
  }
  const scan = await scanner.scan({
    bytes,
    contentType: asset.contentType,
    fileName: asset.originalFileName,
    contentHash,
  });
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const now = new Date();
      const rows = await transaction
        .update(providerFeatureAssets)
        .set({
          scanStatus: scan.clean ? 'clean' : 'rejected',
          scanEvidenceReference: scan.evidenceReference,
          scannedAt: now,
          status: scan.clean ? 'ready' : 'failed',
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(
          and(
            eq(providerFeatureAssets.id, input.assetId),
            eq(providerFeatureAssets.connectionId, input.connectionId),
            eq(providerFeatureAssets.featureKey, input.featureKey),
            eq(providerFeatureAssets.scanStatus, 'pending')
          )
        )
        .returning();
      const updated = rows[0];
      if (!updated) {
        throw new ProviderCommandInvariantError(
          'Provider feature asset changed during scanning',
          'provider_feature_asset_state_conflict'
        );
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: null,
        targetType: 'provider_feature_asset',
        targetId: updated.id,
        action: scan.clean
          ? 'mcards.admin_feature_asset_scan_clean'
          : 'mcards.admin_feature_asset_scan_rejected',
        requestId: input.requestId,
        afterMetadata: {
          connectionId: input.connectionId,
          featureKey: input.featureKey,
          status: updated.status,
          scanStatus: updated.scanStatus,
          scanEvidenceReference: scan.evidenceReference,
        },
      });
      return providerFeatureAssetResult(updated);
    }
  );
}

export async function publishPlatformAdminFeatureAsset(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    versionId: string;
    assetId: string;
    idempotencyKey: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  assertAdminFeatureFlag(dependencies);
  const storage =
    dependencies.storage ?? createSupabaseConfigurationAssetStorage();
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const authority = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    ({ transaction }) => loadAssetAuthority(transaction, input)
  );
  const inputHash = await canonicalSha256({
    connectionId: input.connectionId,
    featureKey: input.featureKey,
    providerFeatureId: authority.providerFeatureId,
    versionId: authority.versionId,
    versionContentHash: authority.contentHash,
    assetId: authority.asset.id,
    purpose: authority.asset.purpose,
    assetContentHash: authority.asset.contentHash,
  });
  const replay = await loadAssetCommandReplay(database, {
    userId: input.userId,
    operationKey: operationForPurpose(authority.asset.purpose).key,
    idempotencyKey: input.idempotencyKey,
    inputHash,
    requestId: input.requestId,
  });
  if (replay) return commandResult(replay);
  const bytes = await storage.getPrivate(authority.asset.objectKey);
  if (
    bytes.byteLength !== authority.asset.byteSize
    || createHash('sha256').update(bytes).digest('hex')
      !== authority.asset.contentHash
  ) {
    throw new ProviderCommandInvariantError(
      'Private provider feature asset bytes no longer match metadata',
      'provider_feature_asset_integrity_failed'
    );
  }
  const preflight =
    authority.asset.purpose === 'banner_image'
      ? await ports.admin.read(distributionOperations.adminBannerImages, {
          connection: authority.connection,
          correlationId: `${input.requestId}:preflight`,
          pathParameters: { feature_uuid: authority.providerFeatureId },
        })
      : await ports.admin.read(distributionOperations.adminFeature, {
          connection: authority.connection,
          correlationId: `${input.requestId}:preflight`,
          pathParameters: { feature_uuid: authority.providerFeatureId },
        });
  if (authority.asset.purpose !== 'banner_image') {
    assertFeatureAssetReadbackIdentity(
      preflight.data as Record<string, unknown>,
      authority.providerFeatureId
    );
  }
  const prepared = await persistAssetCommand(database, {
    ...input,
    authority,
    inputHash,
    preflight: preflight.data as Record<string, unknown>,
  });
  if (prepared.replay) return commandResult(prepared.command);

  const file = new Blob([Uint8Array.from(bytes).buffer], {
    type: authority.asset.contentType,
  });
  let writeResult: ProviderResponse<Record<string, unknown>> | null = null;
  let writeError: MCardsProviderError | null = null;
  try {
    const result = await dispatchAssetWrite(
      ports,
      authority,
      file,
      input.requestId
    );
    writeResult = {
      data: result.data as Record<string, unknown>,
      evidence: result.evidence,
    };
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    writeError = error;
  }
  let readback: ProviderResponse<Record<string, unknown>> | null = null;
  let readbackError: MCardsProviderError | null = null;
  if (!writeError || !isDefiniteWriteFailure(writeError)) {
    try {
      const result =
        authority.asset.purpose === 'banner_image'
          ? await ports.admin.read(distributionOperations.adminBannerImages, {
              connection: authority.connection,
              correlationId: `${input.requestId}:readback`,
              pathParameters: { feature_uuid: authority.providerFeatureId },
            })
          : await ports.admin.read(distributionOperations.adminFeature, {
              connection: authority.connection,
              correlationId: `${input.requestId}:readback`,
              pathParameters: { feature_uuid: authority.providerFeatureId },
            });
      if (authority.asset.purpose !== 'banner_image') {
        assertFeatureAssetReadbackIdentity(
          result.data as Record<string, unknown>,
          authority.providerFeatureId
        );
      }
      readback = {
        data: result.data as Record<string, unknown>,
        evidence: result.evidence,
      };
    } catch (error) {
      if (!(error instanceof MCardsProviderError)) throw error;
      readbackError = error;
    }
  }
  return finalizeAssetCommand(database, {
    ...input,
    authority,
    commandId: prepared.command.id,
    writeResult,
    writeError,
    readback,
    readbackError,
  });
}

async function loadAssetCommandReplay(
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
          'The idempotency key is bound to a different feature asset',
          'provider_command_idempotency_conflict'
        );
      }
      return rows[0];
    }
  );
}

async function loadAssetAuthority(
  transaction: DatabaseTransaction,
  input: {
    connectionId: string;
    featureKey: string;
    versionId: string;
    assetId: string;
  }
): Promise<AssetAuthority> {
  const versions = await transaction
    .select()
    .from(providerFeatureVersions)
    .where(
      and(
        eq(providerFeatureVersions.id, input.versionId),
        eq(providerFeatureVersions.connectionId, input.connectionId),
        eq(providerFeatureVersions.featureKey, input.featureKey)
      )
    )
    .limit(1);
  const version = versions[0];
  if (!version) {
    throw new ProviderCommandInvariantError(
      'Approved provider feature version was not found',
      'provider_feature_version_unavailable'
    );
  }
  const link = await loadActiveLink(transaction, input);
  if (link.providerFeatureExternalId !== version.providerFeatureExternalId) {
    throw new ProviderCommandInvariantError(
      'Approved provider feature identity no longer matches its link',
      'provider_feature_version_unavailable'
    );
  }
  const assets = await transaction
    .select()
    .from(providerFeatureAssets)
    .where(
      and(
        eq(providerFeatureAssets.id, input.assetId),
        eq(providerFeatureAssets.connectionId, input.connectionId),
        eq(providerFeatureAssets.featureKey, input.featureKey),
        eq(
          providerFeatureAssets.providerFeatureExternalId,
          link.providerFeatureExternalId
        )
      )
    )
    .limit(1);
  const asset = assets[0];
  if (
    !asset
    || asset.scanStatus !== 'clean'
    || !['ready', 'failed'].includes(asset.status)
  ) {
    throw new ProviderCommandInvariantError(
      'Only a clean approved provider feature asset can publish',
      'provider_feature_asset_not_ready'
    );
  }
  const document = parseProviderFeatureControlDocument(version.document);
  if (!documentReferencesAsset(document, asset.purpose, asset.id)) {
    throw new ProviderCommandInvariantError(
      'The asset is not referenced by the approved provider feature version',
      'provider_feature_asset_not_approved'
    );
  }
  return {
    connection: await resolveActiveProviderConnection(transaction, {
      connectionId: input.connectionId,
      operationKey: operationForPurpose(asset.purpose).key,
    }),
    featureKey: input.featureKey,
    providerFeatureId: link.providerFeatureExternalId,
    versionId: version.id,
    version: version.version,
    contentHash: version.contentHash,
    asset,
  };
}

async function persistAssetCommand(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    idempotencyKey: string;
    requestId: string;
    authority: AssetAuthority;
    inputHash: string;
    preflight: Record<string, unknown>;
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
      const operation = operationForPurpose(input.authority.asset.purpose);
      const existing = await transaction
        .select()
        .from(providerCommandIntents)
        .where(
          and(
            eq(providerCommandIntents.createdByUserId, input.userId),
            eq(providerCommandIntents.operationKey, operation.key),
            eq(providerCommandIntents.idempotencyKey, input.idempotencyKey)
          )
        )
        .limit(1);
      if (existing[0]) {
        if (existing[0].inputHash !== input.inputHash) {
          throw new ProviderCommandInvariantError(
            'The idempotency key is bound to a different feature asset',
            'provider_command_idempotency_conflict'
          );
        }
        return { replay: true as const, command: existing[0] };
      }
      const now = new Date();
      const rows = await transaction
        .insert(providerCommandIntents)
        .values({
          scopeType: 'platform',
          distributorOrganizationId: null,
          configurationVersionId: null,
          providerFeatureVersionId: input.authority.versionId,
          commandKind: 'admin_feature_asset_publish',
          operationKey: operation.key,
          flagKey: adminFeatureFlag,
          aggregateType: 'admin_feature',
          aggregateExternalId: input.authority.providerFeatureId,
          idempotencyKey: input.idempotencyKey,
          inputHash: input.inputHash,
          safeInput: {
            featureKey: input.featureKey,
            assetId: input.authority.asset.id,
            purpose: input.authority.asset.purpose,
            contentHash: input.authority.asset.contentHash,
            version: input.authority.version,
            preflight: input.preflight,
          },
          status: 'dispatching',
          mappingSetId: null,
          connectionId: input.connectionId,
          dispatchCount: 1,
          reconciliationStatus: 'pending',
          createdAt: now,
          createdByUserId: input.userId,
          dispatchedAt: now,
          updatedAt: now,
        })
        .returning();
      const command = rows[0]!;
      await transaction
        .update(providerFeatureAssets)
        .set({
          status: 'publishing',
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(providerFeatureAssets.id, input.authority.asset.id));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: null,
        targetType: 'provider_command',
        targetId: command.id,
        action: 'mcards.admin_feature_asset_dispatched',
        requestId: input.requestId,
        afterMetadata: {
          connectionId: input.connectionId,
          featureKey: input.featureKey,
          providerFeatureId: input.authority.providerFeatureId,
          versionId: input.authority.versionId,
          assetId: input.authority.asset.id,
          purpose: input.authority.asset.purpose,
          operationKey: operation.key,
          inputHash: input.inputHash,
        },
      });
      return { replay: false as const, command };
    }
  );
}

async function dispatchAssetWrite(
  ports: MCardsProviderPorts,
  authority: AssetAuthority,
  file: Blob,
  requestId: string
) {
  const context = {
    connection: authority.connection,
    correlationId: requestId,
    pathParameters: { feature_uuid: authority.providerFeatureId },
    request: { file },
  };
  switch (authority.asset.purpose) {
    case 'display_icon':
      return ports.admin.write(mensaAdminOperations.uploadDisplayIcon, context);
    case 'secondary_display_icon':
      return ports.admin.write(
        mensaAdminOperations.uploadSecondaryDisplayIcon,
        context
      );
    case 'feature_campaign_image':
      return ports.admin.write(
        mensaAdminOperations.uploadFeatureCampaignImage,
        context
      );
    case 'banner_image':
      return ports.admin.write(
        mensaAdminOperations.createBannerImage,
        context
      );
  }
}

async function finalizeAssetCommand(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    requestId: string;
    commandId: string;
    authority: AssetAuthority;
    writeResult: ProviderResponse<Record<string, unknown>> | null;
    writeError: MCardsProviderError | null;
    readback: ProviderResponse<Record<string, unknown>> | null;
    readbackError: MCardsProviderError | null;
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
        .where(eq(providerCommandIntents.id, input.commandId))
        .limit(1)
        .for('update');
      const command = rows[0];
      if (!command) notFound();
      if (command.status !== 'dispatching') return commandResult(command);
      const published = extractPublishedAsset(input);
      const matched = Boolean(published);
      const completedAt = new Date();
      const definiteFailure =
        input.writeError && isDefiniteWriteFailure(input.writeError);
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
          safeProviderResult: input.writeResult?.data ?? null,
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
      await transaction
        .update(providerFeatureAssets)
        .set({
          status: matched ? 'published' : 'failed',
          providerResourceExternalId: published?.providerResourceId ?? null,
          providerUrl: published?.providerUrl ?? null,
          updatedAt: completedAt,
          updatedByUserId: input.userId,
        })
        .where(eq(providerFeatureAssets.id, input.authority.asset.id));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: null,
        targetType: 'provider_command',
        targetId: command.id,
        action: `mcards.admin_feature_asset_${status}`,
        requestId: input.requestId,
        afterMetadata: {
          connectionId: input.connectionId,
          featureKey: input.featureKey,
          providerFeatureId: input.authority.providerFeatureId,
          versionId: input.authority.versionId,
          assetId: input.authority.asset.id,
          purpose: input.authority.asset.purpose,
          status,
          reconciliationStatus,
          providerUrlRecorded: matched,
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

function extractPublishedAsset(input: {
  authority: AssetAuthority;
  writeResult: ProviderResponse<Record<string, unknown>> | null;
  readback: ProviderResponse<Record<string, unknown>> | null;
}) {
  if (!input.writeResult || !input.readback) return null;
  if (input.authority.asset.purpose === 'banner_image') {
    const created = input.writeResult.data.banner_image;
    if (!created || typeof created !== 'object') return null;
    const providerUrl = Reflect.get(created, 'url');
    const providerResourceId = Reflect.get(created, 'uuid');
    const banners = input.readback.data.banner_images;
    if (
      typeof providerUrl !== 'string'
      || typeof providerResourceId !== 'string'
      || !Array.isArray(banners)
      || !banners.some(
        (banner) =>
          banner
          && typeof banner === 'object'
          && Reflect.get(banner, 'uuid') === providerResourceId
          && Reflect.get(banner, 'url') === providerUrl
      )
    ) {
      return null;
    }
    return { providerUrl, providerResourceId };
  }
  const providerUrl = input.writeResult.data.url;
  const field = {
    display_icon: 'display_icon_url',
    secondary_display_icon: 'secondary_display_icon_url',
    feature_campaign_image: 'feature_campaign_image_url',
  }[input.authority.asset.purpose];
  if (
    typeof providerUrl !== 'string'
    || input.readback.data[field] !== providerUrl
  ) {
    return null;
  }
  return { providerUrl, providerResourceId: null };
}

function assertFeatureAssetReadbackIdentity(
  value: Record<string, unknown>,
  expected: string
) {
  if (typeof value.feature_uuid !== 'string') {
    throw new ProviderCommandInvariantError(
      'The provider feature response has no usable identity',
      'provider_feature_identity_mismatch'
    );
  }
  assertProviderFeatureIdentity(value.feature_uuid, expected);
}

function documentReferencesAsset(
  document: ReturnType<typeof parseProviderFeatureControlDocument>,
  purpose: ProviderFeatureAssetPurpose,
  assetId: string
) {
  switch (purpose) {
    case 'display_icon':
      return document.assets.displayIconAssetId === assetId;
    case 'secondary_display_icon':
      return document.assets.secondaryDisplayIconAssetId === assetId;
    case 'feature_campaign_image':
      return document.assets.featureCampaignImageAssetId === assetId;
    case 'banner_image':
      return document.assets.bannerImageAssetIds.includes(assetId);
  }
}

function operationForPurpose(purpose: ProviderFeatureAssetPurpose) {
  switch (purpose) {
    case 'display_icon':
      return mensaAdminOperations.uploadDisplayIcon;
    case 'secondary_display_icon':
      return mensaAdminOperations.uploadSecondaryDisplayIcon;
    case 'feature_campaign_image':
      return mensaAdminOperations.uploadFeatureCampaignImage;
    case 'banner_image':
      return mensaAdminOperations.createBannerImage;
  }
}

async function loadActiveLink(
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
  if (!rows[0]) {
    throw new ProviderCommandInvariantError(
      'An active platform-approved provider feature link is required',
      'provider_feature_link_required'
    );
  }
  return rows[0];
}

function assertAdminFeatureFlag(dependencies: Dependencies) {
  const enabled =
    dependencies.flagEnabled?.(adminFeatureFlag)
    ?? isServerFeatureEnabled(adminFeatureFlag);
  if (!enabled) {
    throw new ProviderCommandInvariantError(
      'Admin feature commands are disabled',
      'provider_command_disabled'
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

function notFound(): never {
  throw new ProviderCommandInvariantError(
    'Provider feature asset or command was not found',
    'provider_feature_asset_not_found'
  );
}
