import { createHash, randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import type { SiteType } from '../domain/site-document';
import {
  siteAssets,
  siteReferenceUsages,
  sites,
} from '../infrastructure/db/schema';
import { createHttpSiteAssetScanner } from '../infrastructure/scanning/http';
import { createSupabaseSiteAssetStorage } from '../infrastructure/storage/supabase';
import type {
  SiteAssetScanner,
  SiteAssetStorage,
} from './ports/assets';
import {
  SiteInvariantError,
  sitePermissionFor,
} from './sites';

const imageMimeTypes = new Map([
  ['image/jpeg', ['jpg', 'jpeg']],
  ['image/png', ['png']],
  ['image/webp', ['webp']],
  ['image/gif', ['gif']],
]);
const assetKinds = ['image', 'logo', 'icon'] as const;
type SiteAssetKind = (typeof assetKinds)[number];
const maximumImageBytes = 12 * 1_024 * 1_024;

type AssetDependencies = {
  storage?: SiteAssetStorage;
  scanner?: SiteAssetScanner;
};

function validateAssetMetadata(input: {
  kind: SiteAssetKind;
  fileName: string;
  mimeType: string;
  byteSize: number;
  checksum: string;
}) {
  const fileName = input.fileName.trim();
  const mimeType = input.mimeType.trim().toLowerCase();
  const extension = fileName.split('.').at(-1)?.toLowerCase() ?? '';
  if (
    !assetKinds.includes(input.kind) ||
    !imageMimeTypes.get(mimeType)?.includes(extension) ||
    !/^[^/\\\0]{1,240}$/.test(fileName) ||
    !Number.isInteger(input.byteSize) ||
    input.byteSize < 1 ||
    input.byteSize > maximumImageBytes ||
    !/^[0-9a-f]{64}$/.test(input.checksum)
  ) {
    throw new SiteInvariantError(
      'Site images require a valid JPEG, PNG, WebP, or GIF name, MIME type, size, and SHA-256 checksum',
      'site_asset_metadata_invalid'
    );
  }
  return { fileName, mimeType, extension };
}

function hasExpectedSignature(bytes: Uint8Array, mimeType: string) {
  if (mimeType === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return [137, 80, 78, 71, 13, 10, 26, 10].every(
      (value, index) => bytes[index] === value
    );
  }
  if (mimeType === 'image/webp') {
    return (
      Buffer.from(bytes.slice(0, 4)).toString('ascii') === 'RIFF' &&
      Buffer.from(bytes.slice(8, 12)).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'image/gif') {
    return ['GIF87a', 'GIF89a'].includes(
      Buffer.from(bytes.slice(0, 6)).toString('ascii')
    );
  }
  return false;
}

function serializeAsset(asset: typeof siteAssets.$inferSelect) {
  return {
    id: asset.id,
    siteId: asset.siteId,
    kind: asset.kind,
    mimeType: asset.mimeType,
    byteSize: asset.byteSize,
    width: asset.width,
    height: asset.height,
    checksum: asset.checksum,
    status: asset.status,
    scanStatus: asset.scanStatus,
    rejectionReason: asset.rejectionReason,
    derivatives: asset.derivatives,
    metadata: asset.metadata,
    createdAt: asset.createdAt.toISOString(),
    updatedAt: asset.updatedAt.toISOString(),
  };
}

async function assertAssetSite(
  transaction: Parameters<
    Parameters<Database['transaction']>[0]
  >[0],
  input: {
    siteId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
  }
) {
  const rows = await transaction
    .select({ id: sites.id, status: sites.status })
    .from(sites)
    .where(
      and(
        eq(sites.id, input.siteId),
        eq(sites.ownerOrganizationId, input.ownerOrganizationId),
        eq(sites.siteType, input.siteType)
      )
    )
    .limit(1);
  if (!rows[0]) {
    throw new SiteInvariantError('The site was not found', 'site_not_found');
  }
  if (rows[0].status === 'archived') {
    throw new SiteInvariantError(
      'Archived site assets cannot be changed',
      'site_archived'
    );
  }
}

export async function listSiteAssets(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'read'),
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      await assertAssetSite(transaction, input);
      const rows = await transaction
        .select()
        .from(siteAssets)
        .where(eq(siteAssets.siteId, input.siteId));
      return rows.map(serializeAsset);
    }
  );
}

export async function createSiteAsset(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    kind: SiteAssetKind;
    fileName: string;
    mimeType: string;
    byteSize: number;
    checksum: string;
    requestId: string;
  },
  dependencies: AssetDependencies = {}
) {
  const metadata = validateAssetMetadata(input);
  const storage =
    dependencies.storage ?? createSupabaseSiteAssetStorage();
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'assets'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await assertAssetSite(transaction, input);
      const assetId = randomUUID();
      const objectKey = [
        'sites',
        input.siteId,
        assetId,
        `source.${metadata.extension}`,
      ].join('/');
      const now = new Date();
      const rows = await transaction
        .insert(siteAssets)
        .values({
          id: assetId,
          siteId: input.siteId,
          ownerOrganizationId: input.ownerOrganizationId,
          kind: input.kind,
          storageBucket: storage.bucket,
          objectKey,
          mimeType: metadata.mimeType,
          byteSize: input.byteSize,
          checksum: input.checksum,
          status: 'processing',
          scanStatus: 'pending',
          metadata: { originalFileName: metadata.fileName },
          createdAt: now,
          createdByUserId: input.userId,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .returning();
      const grant = await storage.createUploadGrant(objectKey);
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'site_asset',
        targetId: assetId,
        action: 'site.asset_upload_authorized',
        requestId: input.requestId,
        afterMetadata: {
          kind: input.kind,
          mimeType: metadata.mimeType,
          byteSize: input.byteSize,
          checksum: input.checksum,
        },
      });
      return { asset: serializeAsset(rows[0]!), uploadGrant: grant };
    }
  );
}

export async function issueSiteAssetUploadGrant(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    assetId: string;
    requestId: string;
  },
  dependencies: AssetDependencies = {}
) {
  const storage =
    dependencies.storage ?? createSupabaseSiteAssetStorage();
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'assets'),
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      await assertAssetSite(transaction, input);
      const rows = await transaction
        .select()
        .from(siteAssets)
        .where(
          and(
            eq(siteAssets.id, input.assetId),
            eq(siteAssets.siteId, input.siteId)
          )
        )
        .limit(1);
      const asset = rows[0];
      if (
        !asset ||
        asset.status !== 'processing' ||
        asset.scanStatus !== 'pending'
      ) {
        throw new SiteInvariantError(
          'The asset is not eligible for upload',
          asset ? 'site_asset_state_invalid' : 'site_asset_not_found'
        );
      }
      return storage.createUploadGrant(asset.objectKey);
    }
  );
}

export async function scanAndProcessSiteAsset(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    assetId: string;
    requestId: string;
  },
  dependencies: AssetDependencies = {}
) {
  const storage =
    dependencies.storage ?? createSupabaseSiteAssetStorage();
  const scanner = dependencies.scanner ?? createHttpSiteAssetScanner();
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'assets'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await assertAssetSite(transaction, input);
      const rows = await transaction
        .select()
        .from(siteAssets)
        .where(
          and(
            eq(siteAssets.id, input.assetId),
            eq(siteAssets.siteId, input.siteId)
          )
        )
        .limit(1)
        .for('update');
      const asset = rows[0];
      if (!asset) {
        throw new SiteInvariantError(
          'The site asset was not found',
          'site_asset_not_found'
        );
      }
      if (asset.status === 'ready' && asset.scanStatus === 'clean') {
        return serializeAsset(asset);
      }
      if (asset.status !== 'processing' || asset.scanStatus !== 'pending') {
        throw new SiteInvariantError(
          'The site asset cannot be scanned in its current state',
          'site_asset_state_invalid'
        );
      }
      const bytes = await storage.getPrivate(asset.objectKey);
      const checksum = createHash('sha256').update(bytes).digest('hex');
      if (
        checksum !== asset.checksum ||
        bytes.byteLength !== asset.byteSize ||
        !hasExpectedSignature(bytes, asset.mimeType)
      ) {
        throw new SiteInvariantError(
          'Uploaded asset bytes do not match their declared identity',
          'site_asset_integrity_failed'
        );
      }
      const scan = await scanner.scan({
        bytes,
        contentType: asset.mimeType,
        fileName: String(asset.metadata.originalFileName ?? 'asset'),
        checksum,
      });
      const now = new Date();
      if (!scan.clean) {
        const rejected = await transaction
          .update(siteAssets)
          .set({
            status: 'rejected',
            scanStatus: 'infected',
            rejectionReason: 'malware_scan_rejected',
            metadata: {
              ...asset.metadata,
              scanEvidenceReference: scan.evidenceReference,
            },
            updatedAt: now,
            updatedByUserId: input.userId,
          })
          .where(eq(siteAssets.id, asset.id))
          .returning();
        await appendAuditEvent(transaction, {
          ...auditActorFromAuthorization(input.userId, decision),
          selectedOrganizationId: input.ownerOrganizationId,
          targetType: 'site_asset',
          targetId: asset.id,
          action: 'site.asset_rejected',
          requestId: input.requestId,
          afterMetadata: { reason: 'malware_scan_rejected' },
        });
        return serializeAsset(rejected[0]!);
      }

      let image: ReturnType<typeof sharp>;
      try {
        image = sharp(bytes, {
          failOn: 'warning',
          limitInputPixels: 40_000_000,
        }).rotate();
        const metadata = await image.metadata();
        if (
          !metadata.width ||
          !metadata.height ||
          metadata.width > 10_000 ||
          metadata.height > 10_000
        ) {
          throw new Error('invalid image dimensions');
        }
      } catch {
        throw new SiteInvariantError(
          'The uploaded image cannot be safely decoded',
          'site_asset_decode_failed'
        );
      }
      const publicBytes = await image
        .clone()
        .webp({ quality: 88, effort: 4 })
        .toBuffer();
      const thumbnailBytes = await image
        .clone()
        .resize({
          width: 640,
          height: 640,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 82, effort: 4 })
        .toBuffer();
      const publicMetadata = await sharp(publicBytes).metadata();
      const thumbnailMetadata = await sharp(thumbnailBytes).metadata();
      const publicKey = `sites/${asset.siteId}/${asset.id}/public.webp`;
      const thumbnailKey = `sites/${asset.siteId}/${asset.id}/thumbnail.webp`;
      await storage.putPrivate({
        objectKey: publicKey,
        bytes: publicBytes,
        contentType: 'image/webp',
      });
      try {
        await storage.putPrivate({
          objectKey: thumbnailKey,
          bytes: thumbnailBytes,
          contentType: 'image/webp',
        });
      } catch (error) {
        await storage.removePrivate([publicKey]).catch(() => undefined);
        throw error;
      }
      const derivative = (
        objectKey: string,
        derivativeBytes: Uint8Array,
        width?: number,
        height?: number
      ) => ({
        objectKey,
        mimeType: 'image/webp',
        byteSize: derivativeBytes.byteLength,
        checksum: createHash('sha256')
          .update(derivativeBytes)
          .digest('hex'),
        width: width ?? null,
        height: height ?? null,
      });
      const derivatives = {
        public: derivative(
          publicKey,
          publicBytes,
          publicMetadata.width,
          publicMetadata.height
        ),
        thumbnail: derivative(
          thumbnailKey,
          thumbnailBytes,
          thumbnailMetadata.width,
          thumbnailMetadata.height
        ),
      };
      const readyRows = await transaction
        .update(siteAssets)
        .set({
          status: 'ready',
          scanStatus: 'clean',
          mimeType: 'image/webp',
          byteSize: publicBytes.byteLength,
          width: publicMetadata.width,
          height: publicMetadata.height,
          checksum: derivatives.public.checksum,
          derivatives,
          metadata: {
            ...asset.metadata,
            sourceChecksum: asset.checksum,
            sourceMimeType: asset.mimeType,
            scanEvidenceReference: scan.evidenceReference,
            metadataStripped: true,
          },
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(siteAssets.id, asset.id))
        .returning();
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'site_asset',
        targetId: asset.id,
        action: 'site.asset_ready',
        requestId: input.requestId,
        afterMetadata: {
          mimeType: 'image/webp',
          byteSize: publicBytes.byteLength,
          width: publicMetadata.width ?? null,
          height: publicMetadata.height ?? null,
          checksum: derivatives.public.checksum,
        },
      });
      return serializeAsset(readyRows[0]!);
    }
  );
}

export async function deleteSiteAsset(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    assetId: string;
    requestId: string;
  },
  dependencies: AssetDependencies = {}
) {
  const storage =
    dependencies.storage ?? createSupabaseSiteAssetStorage();
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'assets'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await assertAssetSite(transaction, input);
      const rows = await transaction
        .select()
        .from(siteAssets)
        .where(
          and(
            eq(siteAssets.id, input.assetId),
            eq(siteAssets.siteId, input.siteId)
          )
        )
        .limit(1)
        .for('update');
      const asset = rows[0];
      if (!asset || asset.status === 'deleted') {
        throw new SiteInvariantError(
          'The site asset was not found',
          'site_asset_not_found'
        );
      }
      const usages = await transaction
        .select({ id: siteReferenceUsages.id })
        .from(siteReferenceUsages)
        .where(eq(siteReferenceUsages.assetId, asset.id))
        .limit(1);
      if (usages[0]) {
        throw new SiteInvariantError(
          'Referenced assets cannot be deleted',
          'site_asset_in_use'
        );
      }
      const derivativeKeys = Object.values(asset.derivatives).flatMap(
        (value) =>
          typeof value === 'object' &&
          value !== null &&
          'objectKey' in value &&
          typeof value.objectKey === 'string'
            ? [value.objectKey]
            : []
      );
      await storage.removePrivate([asset.objectKey, ...derivativeKeys]);
      const now = new Date();
      const deleted = await transaction
        .update(siteAssets)
        .set({
          status: 'deleted',
          deletedAt: now,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(siteAssets.id, asset.id))
        .returning();
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'site_asset',
        targetId: asset.id,
        action: 'site.asset_deleted',
        requestId: input.requestId,
      });
      return serializeAsset(deleted[0]!);
    }
  );
}

export async function resolvePublishedSiteAsset(
  database: Database,
  storage: SiteAssetStorage,
  assetId: string
) {
  const rows = await database.execute<{
    storage_bucket: string;
    object_key: string;
    checksum: string;
  }>(sql`
    select "storage_bucket", "object_key", "checksum"
    from "app"."resolve_public_site_asset"(${assetId}::uuid)
  `);
  const asset = rows[0];
  if (
    !asset ||
    asset.storage_bucket !== storage.bucket ||
    typeof asset.object_key !== 'string'
  ) {
    throw new SiteInvariantError(
      'The published asset was not found',
      'site_asset_not_found'
    );
  }
  return {
    bytes: await storage.getPrivate(asset.object_key),
    checksum: asset.checksum,
  };
}
