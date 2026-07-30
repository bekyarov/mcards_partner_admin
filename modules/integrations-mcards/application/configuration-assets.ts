import { createHash, randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import {
  isServerFeatureEnabled,
  type ServerFeatureFlag,
} from '@/platform/config/feature-flags';
import { validateConfigurationAsset } from '../domain/configuration-asset';
import {
  configurationAssetPurposes,
  ProviderCommandInvariantError,
  type ConfigurationAssetPurpose,
} from '../domain/provider-command';
import { configurationAssets } from '../infrastructure/db/schema';
import { createHttpConfigurationAssetScanner } from '../infrastructure/scanning/http-asset-scanner';
import { createSupabaseConfigurationAssetStorage } from '../infrastructure/storage/supabase-configuration-assets';
import type {
  ConfigurationAssetScannerPort,
  ConfigurationAssetStoragePort,
} from './ports/configuration-asset-port';

const stylingFlag =
  'mcards.commands.distributor_styling' as const satisfies ServerFeatureFlag;

type Dependencies = {
  storage?: ConfigurationAssetStoragePort;
  scanner?: ConfigurationAssetScannerPort;
  flagEnabled?: (flag: ServerFeatureFlag) => boolean;
};

export async function stageConfigurationAsset(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    purpose: ConfigurationAssetPurpose;
    fileName: string;
    contentType: string;
    bytes: Uint8Array;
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
  if (!configurationAssetPurposes.includes(input.purpose)) {
    throw new ProviderCommandInvariantError(
      'Configuration asset purpose is invalid',
      'configuration_asset_invalid'
    );
  }
  await withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.write',
      requestId: input.requestId,
    },
    async ({ context }) => {
      if (context.selectedOrganization.type !== 'distributor') {
        throw new ProviderCommandInvariantError(
          'A Distributor workspace is required',
          'distributor_workspace_required'
        );
      }
    }
  );
  const validated = await validateConfigurationAsset(input);
  const assetId = randomUUID();
  const objectKey = [
    'configuration',
    input.distributorOrganizationId,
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
    await withAuthorizedRequest(
      database,
      {
        userId: input.userId,
        selectedOrganizationId: input.distributorOrganizationId,
        permissionKey: 'distributor.configuration.write',
        requestId: input.requestId,
      },
      async ({ transaction, decision }) => {
        const now = new Date();
        await transaction.insert(configurationAssets).values({
          id: assetId,
          distributorOrganizationId: input.distributorOrganizationId,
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
          selectedOrganizationId: input.distributorOrganizationId,
          targetType: 'configuration_asset',
          targetId: assetId,
          action: 'configuration.asset_staged',
          requestId: input.requestId,
          afterMetadata: {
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
  return scanConfigurationAsset(
    database,
    {
      userId: input.userId,
      distributorOrganizationId: input.distributorOrganizationId,
      assetId,
      requestId: `${input.requestId}:scan`,
    },
    { ...dependencies, storage }
  );
}

export async function scanConfigurationAsset(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    assetId: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  const asset = await withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.write',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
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
      const row = rows[0];
      if (!row) {
        throw new ProviderCommandInvariantError(
          'Configuration asset was not found',
          'configuration_asset_not_found'
        );
      }
      if (row.scanStatus === 'clean' && row.status === 'ready') {
        return row;
      }
      if (row.scanStatus === 'rejected') {
        throw new ProviderCommandInvariantError(
          'Rejected configuration assets cannot be rescanned',
          'configuration_asset_rejected'
        );
      }
      if (row.status !== 'staged' && row.status !== 'failed') {
        throw new ProviderCommandInvariantError(
          'Configuration asset is not eligible for scanning',
          'configuration_asset_state_conflict'
        );
      }
      return row;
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
      'Private asset bytes no longer match staged metadata',
      'configuration_asset_integrity_failed'
    );
  }
  const scan = await scanner.scan({
    bytes,
    contentType: asset.contentType,
    fileName: asset.originalFileName,
    contentHash,
  });
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.write',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const now = new Date();
      const rows = await transaction
        .update(configurationAssets)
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
            eq(configurationAssets.id, input.assetId),
            eq(
              configurationAssets.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            eq(configurationAssets.scanStatus, 'pending')
          )
        )
        .returning();
      const row = rows[0];
      if (!row) {
        throw new ProviderCommandInvariantError(
          'Configuration asset changed during scanning',
          'configuration_asset_state_conflict'
        );
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'configuration_asset',
        targetId: input.assetId,
        action: scan.clean
          ? 'configuration.asset_scan_clean'
          : 'configuration.asset_scan_rejected',
        requestId: input.requestId,
        afterMetadata: {
          scanStatus: row.scanStatus,
          status: row.status,
          scanEvidenceReference: scan.evidenceReference,
        },
      });
      return assetResult(row);
    }
  );
}

export async function loadConfigurationAssets(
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
    async ({ transaction }) => {
      const rows = await transaction
        .select()
        .from(configurationAssets)
        .where(
          eq(
            configurationAssets.distributorOrganizationId,
            input.distributorOrganizationId
          )
        )
        .orderBy(desc(configurationAssets.createdAt))
        .limit(100);
      return { assets: rows.map(assetResult) };
    }
  );
}

function assetResult(row: typeof configurationAssets.$inferSelect) {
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
    providerUrl: row.providerUrl,
    createdAt: row.createdAt.toISOString(),
    scannedAt: row.scannedAt?.toISOString() ?? null,
  };
}
