import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import {
  configurationRegistry,
  parseConfigurationDocument,
  recomputeEffectiveEntitlements,
} from '@/modules/program-config';
import {
  configurationRoots,
  configurationVersions,
  effectiveEntitlements,
  publishedConfigurationProjections,
} from '@/modules/program-config/infrastructure/db/schema';
import { canonicalSha256 } from '@/platform/idempotency';
import {
  isServerFeatureEnabled,
  type ServerFeatureFlag,
} from '@/platform/config/feature-flags';
import {
  MCardsProviderError,
  type ProviderRequestEvidence,
  type ProviderResponse,
} from '../domain/provider-adapter';
import { ProviderCommandInvariantError } from '../domain/provider-command';
import {
  configurationAssets,
  providerCommandIntents,
} from '../infrastructure/db/schema';
import { lyraHierarchyOperations } from '../infrastructure/http/lyra-operations';
import { mensaDistributorOperations } from '../infrastructure/http/mensa-operations';
import {
  createMCardsProviderPorts,
  type MCardsProviderPorts,
} from '../infrastructure/http/provider-ports';
import { createSupabaseConfigurationAssetStorage } from '../infrastructure/storage/supabase-configuration-assets';
import { resolveMappedProviderContext } from './connection-resolution';
import type { ConfigurationAssetStoragePort } from './ports/configuration-asset-port';
import { assertProviderWritesAllowed } from './provider-write-guard';

const stylingFlag =
  'mcards.commands.distributor_styling' as const satisfies ServerFeatureFlag;

type Dependencies = {
  storage?: ConfigurationAssetStoragePort;
  ports?: MCardsProviderPorts;
  flagEnabled?: (flag: ServerFeatureFlag) => boolean;
};

type PublicationTarget = Awaited<ReturnType<typeof loadAssetPublicationTarget>>;

export async function publishConfigurationAsset(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    assetId: string;
    idempotencyKey: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  const flagEnabled =
    dependencies.flagEnabled ?? ((flag) => isServerFeatureEnabled(flag));
  if (!flagEnabled(stylingFlag)) {
    throw new ProviderCommandInvariantError(
      'Distributor styling commands are disabled',
      'provider_command_disabled'
    );
  }
  const storage =
    dependencies.storage ?? createSupabaseConfigurationAssetStorage();
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const target = await withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      await assertProviderWritesAllowed(
        transaction,
        input.distributorOrganizationId
      );
      return loadAssetPublicationTarget(transaction, input);
    }
  );
  const bytes = await storage.getPrivate(target.asset.objectKey);
  if (
    bytes.byteLength !== target.asset.byteSize
    || createHash('sha256').update(bytes).digest('hex')
      !== target.asset.contentHash
  ) {
    throw new ProviderCommandInvariantError(
      'Private asset bytes no longer match staged metadata',
      'configuration_asset_integrity_failed'
    );
  }
  const preflight = await ports.distributors.read(
    lyraHierarchyOperations.programStyling,
    {
      connection: target.mapped.connection,
      correlationId: `${input.requestId}:preflight`,
      pathParameters: { distributor_card_uuid: target.cardId },
    }
  );
  const inputHash = await canonicalSha256({
    distributorOrganizationId: input.distributorOrganizationId,
    assetId: input.assetId,
    contentHash: target.asset.contentHash,
    purpose: target.asset.purpose,
    configurationVersionId: target.configurationVersionId,
    operationKey: target.operation.key,
  });
  const prepared = await persistAssetCommand(database, {
    ...input,
    target,
    preflight,
    inputHash,
  });
  if (prepared.replay) return assetCommandResult(prepared.command, prepared.asset);

  const file = new Blob([Uint8Array.from(bytes).buffer], {
    type: target.asset.contentType,
  });
  let writeResult: ProviderResponse<
    { mcash_icon_url: string } | { splash_screen_image_url: string }
  > | null = null;
  let writeError: MCardsProviderError | null = null;
  try {
    writeResult = target.asset.purpose === 'mcash_icon'
      ? await ports.distributors.write(
        mensaDistributorOperations.uploadMCashIcon,
        {
          connection: target.mapped.connection,
          correlationId: input.requestId,
          pathParameters: { distributor_card_uuid: target.cardId },
          request: { file },
        }
      )
      : await ports.distributors.write(
        mensaDistributorOperations.uploadSplashScreen,
        {
          connection: target.mapped.connection,
          correlationId: input.requestId,
          pathParameters: { distributor_card_uuid: target.cardId },
          request: { file },
        }
      );
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    writeError = error;
  }
  let readback: ProviderResponse<{
    styling: Record<string, unknown>;
  }> | null = null;
  let readbackError: MCardsProviderError | null = null;
  if (!writeError || !isDefiniteWriteFailure(writeError)) {
    try {
      readback = await ports.distributors.read(
        lyraHierarchyOperations.programStyling,
        {
          connection: target.mapped.connection,
          correlationId: `${input.requestId}:readback`,
          pathParameters: { distributor_card_uuid: target.cardId },
        }
      );
    } catch (error) {
      if (!(error instanceof MCardsProviderError)) throw error;
      readbackError = error;
    }
  }
  return finalizeAssetCommand(database, {
    ...input,
    target,
    commandId: prepared.command.id,
    writeResult,
    writeError,
    readback,
    readbackError,
  });
}

async function loadAssetPublicationTarget(
  transaction: DatabaseTransaction,
  input: {
    distributorOrganizationId: string;
    assetId: string;
  }
) {
  const rows = await transaction
    .select()
    .from(configurationAssets)
    .where(
      and(
        eq(configurationAssets.id, input.assetId),
        eq(
          configurationAssets.distributorOrganizationId,
          input.distributorOrganizationId
        )
      )
    )
    .limit(1);
  const asset = rows[0];
  if (!asset) {
    throw new ProviderCommandInvariantError(
      'Configuration asset was not found',
      'configuration_asset_not_found'
    );
  }
  if (
    asset.scanStatus !== 'clean'
    || !['ready', 'failed'].includes(asset.status)
  ) {
    throw new ProviderCommandInvariantError(
      'Only clean ready assets can be published',
      'configuration_asset_not_ready'
    );
  }
  const kind =
    asset.purpose === 'mcash_icon' ? 'currency_display' : 'card_product';
  await recomputeEffectiveEntitlements(transaction, {
    subjectOrganizationId: input.distributorOrganizationId,
    featureKeys: [configurationRegistry[kind].entitlementKey],
  });
  const entitlement = await transaction
    .select({ status: effectiveEntitlements.status })
    .from(effectiveEntitlements)
    .where(
      and(
        eq(
          effectiveEntitlements.subjectOrganizationId,
          input.distributorOrganizationId
        ),
        eq(
          effectiveEntitlements.featureKey,
          configurationRegistry[kind].entitlementKey
        )
      )
    )
    .limit(1);
  if (entitlement[0]?.status !== 'entitled') {
    throw new ProviderCommandInvariantError(
      'The asset configuration is no longer entitled',
      'provider_command_not_entitled'
    );
  }
  const configurations = await transaction
    .select({
      versionId: configurationVersions.id,
      schemaVersion: configurationVersions.schemaVersion,
      contentHash: configurationVersions.contentHash,
      document: configurationVersions.document,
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
    .where(
      and(
        eq(
          configurationRoots.distributorOrganizationId,
          input.distributorOrganizationId
        ),
        eq(configurationRoots.kind, kind)
      )
    )
    .limit(1);
  const configuration = configurations[0];
  if (!configuration) {
    throw new ProviderCommandInvariantError(
      'Published asset configuration is required',
      'provider_command_configuration_required'
    );
  }
  const document = parseConfigurationDocument(
    kind,
    configuration.schemaVersion,
    configuration.document
  ) as { iconAssetId?: string; splashScreenAssetId?: string };
  const referencedAssetId =
    asset.purpose === 'mcash_icon'
      ? document.iconAssetId
      : document.splashScreenAssetId;
  if (referencedAssetId !== asset.id) {
    throw new ProviderCommandInvariantError(
      'The asset is not referenced by the approved published configuration',
      'configuration_asset_not_approved'
    );
  }
  const operation =
    asset.purpose === 'mcash_icon'
      ? mensaDistributorOperations.uploadMCashIcon
      : mensaDistributorOperations.uploadSplashScreen;
  const mapped = await resolveMappedProviderContext(transaction, {
    distributorOrganizationId: input.distributorOrganizationId,
    operationKey: operation.key,
    requiredResources: ['distributor_card'],
  });
  const cardId = mapped.resources.get('distributor_card')?.[0];
  if (!cardId) {
    throw new ProviderCommandInvariantError(
      'A mapped Distributor card is required',
      'provider_command_mapping_required'
    );
  }
  return {
    asset,
    kind,
    operation,
    mapped,
    cardId,
    configurationVersionId: configuration.versionId,
    configurationHash: configuration.contentHash,
  };
}

async function persistAssetCommand(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    assetId: string;
    idempotencyKey: string;
    requestId: string;
    target: PublicationTarget;
    inputHash: string;
    preflight: ProviderResponse<{ styling: Record<string, unknown> }>;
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
    async ({ transaction, decision }) => {
      await assertProviderWritesAllowed(
        transaction,
        input.distributorOrganizationId
      );
      const current = await loadAssetPublicationTarget(transaction, input);
      if (
        current.configurationVersionId
          !== input.target.configurationVersionId
        || current.configurationHash !== input.target.configurationHash
        || current.mapped.mappingSetId !== input.target.mapped.mappingSetId
      ) {
        throw new ProviderCommandInvariantError(
          'Approved asset state changed during provider preflight',
          'configuration_asset_preflight_stale'
        );
      }
      const existing = await transaction
        .select()
        .from(providerCommandIntents)
        .where(
          and(
            eq(providerCommandIntents.createdByUserId, input.userId),
            eq(providerCommandIntents.operationKey, current.operation.key),
            eq(providerCommandIntents.idempotencyKey, input.idempotencyKey)
          )
        )
        .limit(1);
      if (existing[0]) {
        if (existing[0].inputHash !== input.inputHash) {
          throw new ProviderCommandInvariantError(
            'The idempotency key is bound to different asset intent',
            'provider_command_idempotency_conflict'
          );
        }
        return {
          replay: true,
          command: existing[0],
          asset: current.asset,
        } as const;
      }
      const now = new Date();
      const commands = await transaction
        .insert(providerCommandIntents)
        .values({
          distributorOrganizationId: input.distributorOrganizationId,
          configurationVersionId: current.configurationVersionId,
          commandKind: 'distributor_asset_publish',
          operationKey: current.operation.key,
          flagKey: stylingFlag,
          aggregateType: 'configuration_asset',
          aggregateExternalId: input.assetId,
          idempotencyKey: input.idempotencyKey,
          inputHash: input.inputHash,
          safeInput: {
            assetId: input.assetId,
            purpose: current.asset.purpose,
            contentHash: current.asset.contentHash,
            contentType: current.asset.contentType,
            byteSize: current.asset.byteSize,
            currentStyling: input.preflight.data.styling,
          },
          status: 'dispatching',
          mappingSetId: current.mapped.mappingSetId,
          connectionId: current.mapped.connection.id,
          dispatchCount: 1,
          reconciliationStatus: 'pending',
          createdAt: now,
          createdByUserId: input.userId,
          dispatchedAt: now,
          updatedAt: now,
        })
        .returning();
      await transaction
        .update(configurationAssets)
        .set({
          status: 'publishing',
          providerUrl: null,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(configurationAssets.id, input.assetId));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'provider_command',
        targetId: commands[0]!.id,
        action: 'mcards.configuration_asset_dispatched',
        requestId: input.requestId,
        afterMetadata: {
          assetId: input.assetId,
          purpose: current.asset.purpose,
          operationKey: current.operation.key,
          inputHash: input.inputHash,
        },
      });
      return {
        replay: false,
        command: commands[0]!,
        asset: current.asset,
      } as const;
    }
  );
}

async function finalizeAssetCommand(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    assetId: string;
    requestId: string;
    commandId: string;
    target: PublicationTarget;
    writeResult: ProviderResponse<
      { mcash_icon_url: string } | { splash_screen_image_url: string }
    > | null;
    writeError: MCardsProviderError | null;
    readback: ProviderResponse<{ styling: Record<string, unknown> }> | null;
    readbackError: MCardsProviderError | null;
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
    async ({ transaction, decision }) => {
      const commands = await transaction
        .select()
        .from(providerCommandIntents)
        .where(eq(providerCommandIntents.id, input.commandId))
        .limit(1)
        .for('update');
      const command = commands[0];
      if (!command) {
        throw new ProviderCommandInvariantError(
          'Provider command was not found',
          'provider_command_not_found'
        );
      }
      if (command.status !== 'dispatching') {
        const assets = await transaction
          .select()
          .from(configurationAssets)
          .where(eq(configurationAssets.id, input.assetId))
          .limit(1);
        return assetCommandResult(command, assets[0]!);
      }
      const providerUrl = input.writeResult
        ? 'mcash_icon_url' in input.writeResult.data
          ? input.writeResult.data.mcash_icon_url
          : input.writeResult.data.splash_screen_image_url
        : null;
      const readbackField =
        input.target.asset.purpose === 'mcash_icon'
          ? 'mcash_icon_url'
          : 'splash_screen_image_url';
      const matched = Boolean(
        providerUrl
        && input.readback?.data.styling[readbackField] === providerUrl
      );
      const definiteFailure =
        input.writeError && isDefiniteWriteFailure(input.writeError);
      const status = input.writeError
        ? definiteFailure ? 'failed' : 'ambiguous'
        : 'succeeded';
      const reconciliationStatus = definiteFailure
        ? 'not_started'
        : matched
          ? 'matched'
          : input.readback
            ? 'divergent'
            : 'manual_required';
      const now = new Date();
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
                styling: input.readback.data.styling,
                evidence: safeEvidence(input.readback.evidence),
              }
            : null,
          completedAt: now,
          reconciledAt: matched ? now : null,
          updatedAt: now,
        })
        .where(eq(providerCommandIntents.id, command.id));
      const assets = await transaction
        .update(configurationAssets)
        .set({
          status: matched ? 'published' : 'failed',
          providerUrl: matched ? providerUrl : null,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(configurationAssets.id, input.assetId))
        .returning();
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'configuration_asset',
        targetId: input.assetId,
        action: matched
          ? 'mcards.configuration_asset_published'
          : `mcards.configuration_asset_${status}`,
        requestId: input.requestId,
        afterMetadata: {
          commandId: command.id,
          status,
          reconciliationStatus,
          providerRequestId:
            input.writeResult?.evidence.providerRequestId
            ?? input.writeError?.evidence.providerRequestId
            ?? null,
        },
      });
      return {
        ...assetCommandResult(
          { ...command, status, reconciliationStatus },
          assets[0]!
        ),
        providerRequestId:
          input.writeResult?.evidence.providerRequestId
          ?? input.writeError?.evidence.providerRequestId
          ?? null,
      };
    }
  );
}

function assetCommandResult(
  command: typeof providerCommandIntents.$inferSelect,
  asset: typeof configurationAssets.$inferSelect
) {
  return {
    commandId: command.id,
    assetId: asset.id,
    status: command.status,
    reconciliationStatus: command.reconciliationStatus,
    assetStatus: asset.status,
    providerUrl: asset.providerUrl,
    operationKey: command.operationKey,
    providerRequestId:
      command.requestEvidence
      && typeof command.requestEvidence.providerRequestId === 'string'
        ? command.requestEvidence.providerRequestId
        : null,
  };
}

function safeEvidence(value: ProviderRequestEvidence) {
  return {
    operationKey: value.operationKey,
    connectionId: value.connectionId,
    correlationId: value.correlationId,
    providerRequestId: value.providerRequestId,
    attemptedAt: value.attemptedAt,
    succeededAt: value.succeededAt,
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
