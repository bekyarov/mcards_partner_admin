import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { compileSiteBundle } from '../domain/compiler';
import { requireValidSiteDocument } from '../domain/registry';
import type { SiteType } from '../domain/site-document';
import {
  siteAssets,
  siteDrafts,
  sitePreviewGrants,
  sites,
} from '../infrastructure/db/schema';
import { extractSiteReferences } from './references';
import type { SiteAssetStorage } from './ports/assets';
import {
  resolvePublicationDependencies,
  type PublicBindingResolver,
} from './publication';
import {
  SiteInvariantError,
  sitePermissionFor,
} from './sites';

const minimumLifetimeMinutes = 5;
const maximumLifetimeMinutes = 60;

async function sha256(value: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value)
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function previewToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Buffer.from(bytes).toString('base64url');
}

export async function createSitePreviewGrant(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    expectedDraftRevision: number;
    lifetimeMinutes?: number;
    requestId: string;
  }
) {
  const lifetimeMinutes = input.lifetimeMinutes ?? 30;
  if (
    !Number.isInteger(lifetimeMinutes) ||
    lifetimeMinutes < minimumLifetimeMinutes ||
    lifetimeMinutes > maximumLifetimeMinutes
  ) {
    throw new SiteInvariantError(
      'Preview lifetime must be between 5 and 60 minutes',
      'site_preview_lifetime_invalid'
    );
  }
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'preview'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const rows = await transaction
        .select({
          siteId: sites.id,
          ownerOrganizationId: sites.ownerOrganizationId,
          siteType: sites.siteType,
          status: sites.status,
          draftId: siteDrafts.id,
          revision: siteDrafts.revision,
          schemaVersion: siteDrafts.schemaVersion,
          contentHash: siteDrafts.contentHash,
          document: siteDrafts.document,
        })
        .from(sites)
        .innerJoin(siteDrafts, eq(siteDrafts.siteId, sites.id))
        .where(
          and(
            eq(sites.id, input.siteId),
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, input.siteType)
          )
        )
        .limit(1);
      const row = rows[0];
      if (!row) {
        throw new SiteInvariantError('The site was not found', 'site_not_found');
      }
      if (row.status === 'archived') {
        throw new SiteInvariantError(
          'Archived sites cannot be previewed',
          'site_preview_unavailable'
        );
      }
      if (row.revision !== input.expectedDraftRevision) {
        throw new SiteInvariantError(
          'The draft changed before the preview was created',
          'site_revision_conflict'
        );
      }
      const document = requireValidSiteDocument(row.siteType, row.document);
      const token = previewToken();
      const tokenHash = await sha256(token);
      const now = new Date();
      const expiresAt = new Date(
        now.valueOf() + lifetimeMinutes * 60 * 1_000
      );
      const grants = await transaction
        .insert(sitePreviewGrants)
        .values({
          siteId: row.siteId,
          draftId: row.draftId,
          draftRevision: row.revision,
          schemaVersion: row.schemaVersion,
          contentHash: row.contentHash,
          snapshot: document,
          tokenHash,
          userId: input.userId,
          expiresAt,
          createdAt: now,
        })
        .returning({
          id: sitePreviewGrants.id,
          draftRevision: sitePreviewGrants.draftRevision,
          expiresAt: sitePreviewGrants.expiresAt,
        });
      const grant = grants[0]!;
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'site_preview_grant',
        targetId: grant.id,
        action: 'site.preview_grant_created',
        requestId: input.requestId,
        afterMetadata: {
          siteId: row.siteId,
          draftRevision: row.revision,
          expiresAt: expiresAt.toISOString(),
        },
      });
      return {
        id: grant.id,
        siteId: row.siteId,
        draftRevision: grant.draftRevision,
        expiresAt: grant.expiresAt.toISOString(),
        token,
      };
    }
  );
}

export async function resolveSitePreviewGrant(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    grantId: string;
    token: string;
    requestId: string;
    bindingResolver?: PublicBindingResolver;
  }
) {
  const tokenHash = await sha256(input.token);
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'preview'),
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const now = new Date();
      const rows = await transaction
        .select({
          id: sitePreviewGrants.id,
          siteId: sitePreviewGrants.siteId,
          draftId: sitePreviewGrants.draftId,
          draftRevision: sitePreviewGrants.draftRevision,
          snapshot: sitePreviewGrants.snapshot,
          contentHash: sitePreviewGrants.contentHash,
          createdAt: sitePreviewGrants.createdAt,
          expiresAt: sitePreviewGrants.expiresAt,
          ownerOrganizationId: sites.ownerOrganizationId,
          siteType: sites.siteType,
          capabilityProfileKey: sites.capabilityProfileKey,
          capabilityProfileVersion: sites.capabilityProfileVersion,
          presetKey: sites.presetKey,
          presetVersion: sites.presetVersion,
        })
        .from(sitePreviewGrants)
        .innerJoin(sites, eq(sites.id, sitePreviewGrants.siteId))
        .where(
          and(
            eq(sitePreviewGrants.id, input.grantId),
            eq(sitePreviewGrants.siteId, input.siteId),
            eq(sitePreviewGrants.userId, input.userId),
            eq(sitePreviewGrants.tokenHash, tokenHash),
            isNull(sitePreviewGrants.revokedAt),
            gt(sitePreviewGrants.expiresAt, now),
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, input.siteType)
          )
        )
        .limit(1);
      const grant = rows[0];
      if (!grant) {
        throw new SiteInvariantError(
          'The preview grant is invalid or expired',
          'site_preview_not_found'
        );
      }
      const snapshot = requireValidSiteDocument(
        grant.siteType,
        grant.snapshot
      );
      const resolved = await resolvePublicationDependencies(transaction, {
        siteId: grant.siteId,
        ownerOrganizationId: grant.ownerOrganizationId,
        siteType: grant.siteType,
        document: snapshot,
        bindingResolver: input.bindingResolver,
      });
      const bundle = await compileSiteBundle({
        siteId: grant.siteId,
        ownerOrganizationId: grant.ownerOrganizationId,
        siteType: grant.siteType,
        versionId: grant.id,
        versionNumber: 0,
        compiledAt: grant.createdAt.toISOString(),
        document: resolved.resolvedDocument,
        preset:
          grant.presetKey && grant.presetVersion
            ? { key: grant.presetKey, version: grant.presetVersion }
            : undefined,
        sourceDraftId: grant.draftId,
        sourceDraftRevision: grant.draftRevision,
        bindingResolutions: resolved.bindingResolutions,
        programPresentation: resolved.programPresentation,
      });
      for (const page of Object.values(bundle.pagesByPath)) {
        page.metadata.indexable = false;
      }
      bundle.metadataManifest.sitemapPaths = [];
      return {
        grant: {
          id: grant.id,
          siteId: grant.siteId,
          draftRevision: grant.draftRevision,
          contentHash: grant.contentHash,
          expiresAt: grant.expiresAt.toISOString(),
        },
        bundle,
        directives: {
          robots: 'noindex, nofollow, noarchive',
          allowCustomDomainRedirect: false,
        },
      };
    }
  );
}

export async function revokeSitePreviewGrant(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    grantId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'preview'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const now = new Date();
      const rows = await transaction
        .update(sitePreviewGrants)
        .set({ revokedAt: now })
        .where(
          and(
            eq(sitePreviewGrants.id, input.grantId),
            eq(sitePreviewGrants.siteId, input.siteId),
            eq(sitePreviewGrants.userId, input.userId),
            isNull(sitePreviewGrants.revokedAt)
          )
        )
        .returning({ id: sitePreviewGrants.id });
      if (!rows[0]) {
        throw new SiteInvariantError(
          'The preview grant was not found',
          'site_preview_not_found'
        );
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'site_preview_grant',
        targetId: input.grantId,
        action: 'site.preview_grant_revoked',
        requestId: input.requestId,
        afterMetadata: { revokedAt: now.toISOString() },
      });
      return { id: input.grantId, revokedAt: now.toISOString() };
    }
  );
}

export async function resolveSitePreviewAsset(
  database: Database,
  storage: SiteAssetStorage,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    grantId: string;
    assetId: string;
    token: string;
    requestId: string;
  }
) {
  const tokenHash = await sha256(input.token);
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'preview'),
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const rows = await transaction
        .select({
          snapshot: sitePreviewGrants.snapshot,
          expiresAt: sitePreviewGrants.expiresAt,
          storageBucket: siteAssets.storageBucket,
          derivatives: siteAssets.derivatives,
          checksum: siteAssets.checksum,
        })
        .from(sitePreviewGrants)
        .innerJoin(sites, eq(sites.id, sitePreviewGrants.siteId))
        .innerJoin(
          siteAssets,
          and(
            eq(siteAssets.id, input.assetId),
            eq(siteAssets.siteId, sitePreviewGrants.siteId),
            eq(siteAssets.status, 'ready'),
            eq(siteAssets.scanStatus, 'clean')
          )
        )
        .where(
          and(
            eq(sitePreviewGrants.id, input.grantId),
            eq(sitePreviewGrants.siteId, input.siteId),
            eq(sitePreviewGrants.userId, input.userId),
            eq(sitePreviewGrants.tokenHash, tokenHash),
            isNull(sitePreviewGrants.revokedAt),
            gt(sitePreviewGrants.expiresAt, new Date()),
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, input.siteType)
          )
        )
        .limit(1);
      const row = rows[0];
      const document = row
        ? requireValidSiteDocument(input.siteType, row.snapshot)
        : null;
      const referenced =
        document &&
        extractSiteReferences(document).some(
          (reference) =>
            reference.referenceType === 'asset' &&
            reference.assetId === input.assetId
        );
      const publicDerivative =
        row &&
        typeof row.derivatives.public === 'object' &&
        row.derivatives.public !== null
          ? (row.derivatives.public as Record<string, unknown>)
          : null;
      if (
        !row ||
        !referenced ||
        row.storageBucket !== storage.bucket ||
        typeof publicDerivative?.objectKey !== 'string'
      ) {
        throw new SiteInvariantError(
          'The preview asset was not found',
          'site_preview_asset_not_found'
        );
      }
      return {
        location: await storage.createReadUrl(
          publicDerivative.objectKey,
          300
        ),
        checksum: row.checksum,
        expiresAt: row.expiresAt.toISOString(),
      };
    }
  );
}
