import { createHash } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type {
  Database,
  DatabaseTransaction,
} from '@/lib/db';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import {
  enqueueOutboxJob,
  type OutboxJobHandler,
} from '@/platform/jobs';
import { outboxJobs } from '@/platform/jobs/infrastructure/db/schema';
import { supportsCompiledBundle } from '../domain/compiler';
import type { SiteType } from '../domain/site-document';
import {
  siteAssets,
  siteReferenceUsages,
  sites,
  siteVersions,
  siteVersionThumbnails,
} from '../infrastructure/db/schema';
import { createPuppeteerSiteThumbnailCapture } from '../infrastructure/capture/puppeteer';
import { createSupabaseSiteThumbnailStorage } from '../infrastructure/storage/supabase-thumbnails';
import type {
  SiteThumbnailCapture,
  SiteThumbnailStorage,
} from './ports/thumbnails';
import type { SiteAssetStorage } from './ports/assets';
import {
  createSiteThumbnailCaptureAuthorization,
  siteThumbnailCaptureOrigin,
  siteThumbnailCaptureQuery,
} from './thumbnail-capture-auth';
import { SiteInvariantError, sitePermissionFor } from './sites';

const capturePayloadSchema = z
  .object({
    siteId: z.uuid(),
    versionId: z.uuid(),
  })
  .strict();

const captureWidth = 1440;
const captureHeight = 900;

export async function enqueueSiteThumbnailCapture(
  transaction: DatabaseTransaction,
  input: {
    siteId: string;
    versionId: string;
    ownerOrganizationId: string;
  }
) {
  await transaction
    .insert(siteVersionThumbnails)
    .values({
      siteId: input.siteId,
      versionId: input.versionId,
      ownerOrganizationId: input.ownerOrganizationId,
    })
    .onConflictDoNothing({
      target: siteVersionThumbnails.versionId,
    });
  await enqueueOutboxJob(transaction, {
    type: 'sites.thumbnail.capture',
    schemaVersion: 1,
    aggregateType: 'site_version',
    aggregateId: input.versionId,
    organizationId: input.ownerOrganizationId,
    payload: {
      siteId: input.siteId,
      versionId: input.versionId,
    },
    idempotencyKey: `sites.thumbnail.capture:${input.versionId}`,
    maxAttempts: 6,
  });
}

export async function loadCurrentSiteThumbnail(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    requestId: string;
  },
  dependencies: { storage?: SiteThumbnailStorage } = {}
) {
  const current = await withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'read'),
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const rows = await transaction
        .select({
          siteId: sites.id,
          publicationStatus: sites.publicationStatus,
          publishedVersionId: sites.publishedVersionId,
          thumbnailStatus: siteVersionThumbnails.status,
          storageBucket: siteVersionThumbnails.storageBucket,
          objectKey: siteVersionThumbnails.objectKey,
          capturedAt: siteVersionThumbnails.capturedAt,
          lastErrorCode: siteVersionThumbnails.lastErrorCode,
        })
        .from(sites)
        .leftJoin(
          siteVersionThumbnails,
          eq(siteVersionThumbnails.versionId, sites.publishedVersionId)
        )
        .where(
          and(
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, input.siteType)
          )
        )
        .limit(1);
      const current = rows[0] ?? null;
      if (
        current?.publishedVersionId &&
        !current.thumbnailStatus
      ) {
        await enqueueSiteThumbnailCapture(transaction, {
          siteId: current.siteId,
          versionId: current.publishedVersionId,
          ownerOrganizationId: input.ownerOrganizationId,
        });
        return {
          ...current,
          thumbnailStatus: 'pending' as const,
        };
      }
      return current;
    }
  );

  if (!current) return null;
  const base = {
    siteId: current.siteId,
    publicationStatus: current.publicationStatus,
    publishedVersionId: current.publishedVersionId,
    thumbnail: current.thumbnailStatus
      ? {
          status: current.thumbnailStatus,
          capturedAt: current.capturedAt?.toISOString() ?? null,
          lastErrorCode: current.lastErrorCode,
          url: null as string | null,
        }
      : null,
  };
  if (
    current.thumbnailStatus !== 'ready' ||
    !current.objectKey ||
    !current.storageBucket
  ) {
    return base;
  }
  try {
    const storage =
      dependencies.storage ?? createSupabaseSiteThumbnailStorage();
    if (storage.bucket !== current.storageBucket) return base;
    return {
      ...base,
      thumbnail: {
        ...base.thumbnail!,
        url: await storage.createReadUrl(current.objectKey, 15 * 60),
      },
    };
  } catch {
    return base;
  }
}

export async function retryCurrentSiteThumbnailCapture(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteId: string;
    siteType: SiteType;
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
      const rows = await transaction
        .select({
          siteId: sites.id,
          publishedVersionId: sites.publishedVersionId,
          thumbnailId: siteVersionThumbnails.id,
          thumbnailStatus: siteVersionThumbnails.status,
        })
        .from(sites)
        .leftJoin(
          siteVersionThumbnails,
          eq(siteVersionThumbnails.versionId, sites.publishedVersionId)
        )
        .where(
          and(
            eq(sites.id, input.siteId),
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, input.siteType)
          )
        )
        .limit(1);
      const current = rows[0];
      if (
        !current?.publishedVersionId ||
        !current.thumbnailId ||
        current.thumbnailStatus === 'ready'
      ) {
        return current ?? null;
      }

      const now = new Date();
      const jobs = await transaction
        .select({
          id: outboxJobs.id,
          status: outboxJobs.status,
          attemptCount: outboxJobs.attemptCount,
          maxAttempts: outboxJobs.maxAttempts,
        })
        .from(outboxJobs)
        .where(
          and(
            eq(outboxJobs.type, 'sites.thumbnail.capture'),
            eq(outboxJobs.aggregateType, 'site_version'),
            eq(outboxJobs.aggregateId, current.publishedVersionId),
            eq(outboxJobs.organizationId, input.ownerOrganizationId),
            inArray(outboxJobs.status, ['pending', 'dead_letter'])
          )
        )
        .limit(1)
        .for('update');
      const job = jobs[0];
      if (!job) return current;

      await transaction
        .update(outboxJobs)
        .set({
          status: 'pending',
          availableAt: now,
          maxAttempts:
            job.status === 'dead_letter'
              ? Math.max(job.maxAttempts, job.attemptCount + 1)
              : job.maxAttempts,
          manualRetryCount:
            job.status === 'dead_letter'
              ? sql`${outboxJobs.manualRetryCount} + 1`
              : outboxJobs.manualRetryCount,
          lastManualRetryAt:
            job.status === 'dead_letter'
              ? now
              : outboxJobs.lastManualRetryAt,
          leaseOwner: null,
          leaseExpiresAt: null,
          completedAt: null,
          lastErrorCode: null,
          lastErrorDetail: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(outboxJobs.id, job.id),
            inArray(outboxJobs.status, ['pending', 'dead_letter'])
          )
        );
      await transaction
        .update(siteVersionThumbnails)
        .set({
          status: 'pending',
          lastErrorCode: null,
          lastErrorDetail: null,
          updatedAt: now,
        })
        .where(eq(siteVersionThumbnails.id, current.thumbnailId));

      return {
        ...current,
        thumbnailStatus: 'pending' as const,
      };
    }
  );
}

async function withThumbnailWorkerContext<T>(
  database: Database,
  organizationId: string,
  callback: (transaction: DatabaseTransaction) => Promise<T>
) {
  return database.transaction(async (transaction) => {
    await transaction.execute(sql`
      select
        set_config('app.user_id', '', true),
        set_config('app.selected_organization_id', ${organizationId}, true),
        set_config('app.request_id', '', true),
        set_config('app.access_path', 'system', true)
    `);
    return callback(transaction);
  });
}

function captureUrlFor(
  input: { organizationId: string; versionId: string },
  environment: Readonly<Record<string, string | undefined>>
) {
  const authorization = createSiteThumbnailCaptureAuthorization(
    input,
    environment
  );
  const url = new URL(
    `/internal/site-thumbnail/${input.versionId}`,
    siteThumbnailCaptureOrigin(environment)
  );
  url.search = siteThumbnailCaptureQuery(authorization);
  return url.toString();
}

function captureFailure(error: unknown) {
  const code =
    error instanceof Error && /^[a-z][a-z0-9_]{2,99}$/.test(error.message)
      ? error.message
      : error instanceof Error
        ? error.name
        : 'UnknownError';
  const detail =
    error instanceof Error
      ? error.message.slice(0, 500)
      : 'Site thumbnail capture failed';
  return { code: code.slice(0, 100), detail };
}

export function createSiteThumbnailCaptureHandler(
  database: Database,
  dependencies: {
    capture?: SiteThumbnailCapture;
    storage?: SiteThumbnailStorage;
    environment?: Readonly<Record<string, string | undefined>>;
  } = {}
): OutboxJobHandler {
  return async (job) => {
    const parsed = capturePayloadSchema.safeParse(job.payload);
    if (
      job.type !== 'sites.thumbnail.capture' ||
      job.schemaVersion !== 1 ||
      job.aggregateType !== 'site_version' ||
      !job.organizationId ||
      !parsed.success ||
      parsed.data.versionId !== job.aggregateId
    ) {
      return {
        outcome: 'failed',
        errorCode: 'site_thumbnail_job_invalid',
        retryable: false,
      };
    }
    const organizationId = job.organizationId;
    const thumbnail = await withThumbnailWorkerContext(
      database,
      organizationId,
      async (transaction) => {
        const rows = await transaction
          .select({
            id: siteVersionThumbnails.id,
            status: siteVersionThumbnails.status,
            siteId: siteVersionThumbnails.siteId,
          })
          .from(siteVersionThumbnails)
          .innerJoin(
            siteVersions,
            eq(siteVersions.id, siteVersionThumbnails.versionId)
          )
          .where(
            and(
              eq(siteVersionThumbnails.versionId, parsed.data.versionId),
              eq(siteVersionThumbnails.siteId, parsed.data.siteId),
              eq(
                siteVersionThumbnails.ownerOrganizationId,
                organizationId
              ),
              eq(siteVersions.siteId, parsed.data.siteId)
            )
          )
          .limit(1);
        return rows[0] ?? null;
      }
    );
    if (!thumbnail) return { outcome: 'cancelled' };
    if (thumbnail.status === 'ready') return { outcome: 'succeeded' };

    const environment = dependencies.environment ?? process.env;
    try {
      const capture =
        dependencies.capture ?? createPuppeteerSiteThumbnailCapture(environment);
      const storage =
        dependencies.storage ?? createSupabaseSiteThumbnailStorage(environment);
      const image = await capture.capture({
        url: captureUrlFor(
          { organizationId, versionId: parsed.data.versionId },
          environment
        ),
        versionId: parsed.data.versionId,
        width: captureWidth,
        height: captureHeight,
      });
      if (
        image.contentType !== 'image/webp' ||
        image.width !== captureWidth ||
        image.height !== captureHeight ||
        image.bytes.byteLength === 0
      ) {
        throw new Error('site_thumbnail_capture_invalid');
      }
      const objectKey = `site-thumbnails/${parsed.data.siteId}/${parsed.data.versionId}/desktop.webp`;
      const checksum = createHash('sha256').update(image.bytes).digest('hex');
      await storage.put({
        objectKey,
        bytes: image.bytes,
        contentType: image.contentType,
        cacheControl: '31536000',
      });
      await withThumbnailWorkerContext(
        database,
        organizationId,
        async (transaction) => {
          await transaction
            .update(siteVersionThumbnails)
            .set({
              status: 'ready',
              storageBucket: storage.bucket,
              objectKey,
              mimeType: image.contentType,
              byteSize: image.bytes.byteLength,
              width: image.width,
              height: image.height,
              checksum,
              capturedAt: new Date(),
              lastErrorCode: null,
              lastErrorDetail: null,
              updatedAt: new Date(),
            })
            .where(eq(siteVersionThumbnails.id, thumbnail.id));
        }
      );
      return { outcome: 'succeeded' };
    } catch (error) {
      const failure = captureFailure(error);
      const retryable =
        !(
          error instanceof SiteInvariantError &&
          (error.code === 'site_thumbnail_storage_unavailable' ||
            error.code === 'site_thumbnail_storage_failed')
        );
      const exhausted =
        !retryable || job.attemptCount >= job.maxAttempts;
      await withThumbnailWorkerContext(
        database,
        organizationId,
        async (transaction) => {
          await transaction
            .update(siteVersionThumbnails)
            .set({
              status: exhausted ? 'failed' : 'pending',
              lastErrorCode: failure.code,
              lastErrorDetail: failure.detail,
              updatedAt: new Date(),
            })
            .where(eq(siteVersionThumbnails.id, thumbnail.id));
        }
      );
      return {
        outcome: 'failed',
        errorCode: failure.code,
        errorDetail: failure.detail,
        retryable,
      };
    }
  };
}

export async function resolveSiteThumbnailCapture(
  database: Database,
  input: { organizationId: string; versionId: string }
) {
  return withThumbnailWorkerContext(
    database,
    input.organizationId,
    async (transaction) => {
      const rows = await transaction
        .select({
          siteId: sites.id,
          bundle: siteVersions.bundle,
        })
        .from(siteVersions)
        .innerJoin(sites, eq(sites.id, siteVersions.siteId))
        .where(
          and(
            eq(siteVersions.id, input.versionId),
            eq(sites.ownerOrganizationId, input.organizationId)
          )
        )
        .limit(1);
      const row = rows[0];
      if (!row || !supportsCompiledBundle(row.bundle)) return null;
      const page =
        row.bundle.pagesByPath['/'] ??
        Object.values(row.bundle.pagesByPath)[0];
      if (!page) return null;
      return { ...row, page };
    }
  );
}

export async function resolveSiteThumbnailCaptureAsset(
  database: Database,
  input: {
    organizationId: string;
    versionId: string;
    assetId: string;
  },
  storage: SiteAssetStorage
) {
  const asset = await withThumbnailWorkerContext(
    database,
    input.organizationId,
    async (transaction) => {
      const rows = await transaction
        .select({
          storageBucket: siteAssets.storageBucket,
          objectKey: siteAssets.objectKey,
          derivatives: siteAssets.derivatives,
        })
        .from(siteReferenceUsages)
        .innerJoin(
          siteAssets,
          eq(siteAssets.id, siteReferenceUsages.assetId)
        )
        .innerJoin(sites, eq(sites.id, siteReferenceUsages.siteId))
        .where(
          and(
            eq(siteReferenceUsages.versionId, input.versionId),
            eq(siteReferenceUsages.assetId, input.assetId),
            eq(sites.ownerOrganizationId, input.organizationId),
            eq(siteAssets.status, 'ready'),
            eq(siteAssets.scanStatus, 'clean')
          )
        )
        .limit(1);
      return rows[0] ?? null;
    }
  );
  if (!asset || asset.storageBucket !== storage.bucket) return null;
  const publicDerivative = asset.derivatives.public;
  const objectKey =
    publicDerivative &&
    typeof publicDerivative === 'object' &&
    !Array.isArray(publicDerivative) &&
    'objectKey' in publicDerivative &&
    typeof publicDerivative.objectKey === 'string'
      ? publicDerivative.objectKey
      : asset.objectKey;
  return storage.createReadUrl(objectKey, 5 * 60);
}
