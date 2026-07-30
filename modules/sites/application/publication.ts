import {
  and,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  or,
} from 'drizzle-orm';
import type {
  Database,
  DatabaseTransaction,
} from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { organizationRelationships } from '@/modules/organizations/infrastructure/db/schema';
import {
  canonicalSha256,
  claimIdempotencyKey,
  completeIdempotencyKey,
} from '@/platform/idempotency';
import { enqueueOutboxJob } from '@/platform/jobs';
import {
  compileSiteBundle,
  supportsCompiledBundle,
  type BindingResolution,
  type CompiledProgramPresentation,
  type PublishedSiteBundle,
} from '../domain/compiler';
import { requirePublishableSiteDocument } from '../domain/publication-validation';
import type {
  DataBinding,
  SiteDocument,
  SitePage,
  SiteType,
} from '../domain/site-document';
import {
  governedSitePackages,
  governedSitePackageVersions,
  siteAssets,
  siteContentEntries,
  siteContentEntryVersions,
  siteDrafts,
  siteModerationSubmissions,
  sitePublishingPolicies,
  siteReferenceUsages,
  sites,
  siteVersions,
} from '../infrastructure/db/schema';
import {
  extractSiteReferences,
  type ExtractedSiteReference,
} from './references';
import {
  SiteInvariantError,
  sitePermissionFor,
} from './sites';
import { ensureDefaultSitePlatformRoute } from './default-route';
import { enqueueSiteThumbnailCapture } from './thumbnails';

const idempotencyWindowMs = 24 * 60 * 60 * 1_000;

export type PublicBindingResolver = {
  resolve(
    transaction: DatabaseTransaction,
    input: {
      ownerOrganizationId: string;
      siteId: string;
      siteType: SiteType;
      pageId: string;
      sectionId: string;
      bindingKey: string;
      binding: DataBinding;
    }
  ): Promise<BindingResolution>;
  resolveProgramPresentation?(
    transaction: DatabaseTransaction,
    input: {
      ownerOrganizationId: string;
      siteId: string;
      siteType: SiteType;
    }
  ): Promise<CompiledProgramPresentation | undefined>;
};

export type PublishSiteResult = {
  version: ReturnType<typeof serializeSiteVersion>;
  replayed: boolean;
};

export function serializeSiteVersion(
  version: typeof siteVersions.$inferSelect
) {
  return {
    id: version.id,
    siteId: version.siteId,
    versionNumber: version.versionNumber,
    sourceDraftId: version.sourceDraftId,
    sourceDraftRevision: version.sourceDraftRevision,
    schemaVersion: version.schemaVersion,
    contentHash: version.contentHash,
    bundle: version.bundle,
    publishReason: version.publishReason,
    rollbackOfVersionId: version.rollbackOfVersionId,
    publishedAt: version.publishedAt.toISOString(),
    createdByUserId: version.createdByUserId,
  };
}

export function publicationReferenceValues(
  siteId: string,
  versionId: string,
  reference: ExtractedSiteReference
) {
  return {
    siteId,
    draftId: null,
    versionId,
    referenceType: reference.referenceType,
    assetId: reference.referenceType === 'asset' ? reference.assetId : null,
    contentEntryVersionId:
      reference.referenceType === 'content_entry'
        ? reference.contentEntryVersionId
        : null,
    governedPackageVersionId:
      reference.referenceType === 'governed_package'
        ? reference.governedPackageVersionId
        : null,
    bindingType:
      reference.referenceType === 'binding' ? reference.bindingType : null,
    bindingReferenceId:
      reference.referenceType === 'binding'
        ? reference.bindingReferenceId
        : null,
    pageId: reference.pageId ?? null,
    sectionId: reference.sectionId ?? null,
    fieldPath: reference.fieldPath,
    behavior:
      reference.referenceType === 'binding' ? reference.behavior : null,
  };
}

function replaceLibraryValues(
  value: unknown,
  valuesByVersionId: ReadonlyMap<string, unknown>
): unknown {
  if (Array.isArray(value)) {
    return value.map((item) =>
      replaceLibraryValues(item, valuesByVersionId)
    );
  }
  if (typeof value !== 'object' || value === null) return value;
  const record = value as Record<string, unknown>;
  if (
    record.mode === 'library' &&
    typeof record.entryVersionId === 'string'
  ) {
    const resolved = valuesByVersionId.get(record.entryVersionId);
    if (!resolved) {
      throw new SiteInvariantError(
        'A referenced library entry is unavailable',
        'site_content_reference_unavailable'
      );
    }
    return { mode: 'local', value: structuredClone(resolved) };
  }
  return Object.fromEntries(
    Object.entries(record).map(([key, nested]) => [
      key,
      replaceLibraryValues(nested, valuesByVersionId),
    ])
  );
}

export async function resolvePublicationDependencies(
  transaction: DatabaseTransaction,
  input: {
    siteId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    document: SiteDocument;
    bindingResolver?: PublicBindingResolver;
  }
) {
  const references = extractSiteReferences(input.document);
  const assetIds = references.flatMap((reference) =>
    reference.referenceType === 'asset' ? [reference.assetId] : []
  );
  if (assetIds.length > 0) {
    const assets = await transaction
      .select({
        id: siteAssets.id,
        siteId: siteAssets.siteId,
        ownerOrganizationId: siteAssets.ownerOrganizationId,
        status: siteAssets.status,
        scanStatus: siteAssets.scanStatus,
      })
      .from(siteAssets)
      .where(inArray(siteAssets.id, assetIds));
    const readyIds = new Set(
      assets
        .filter(
          (asset) =>
            asset.siteId === input.siteId &&
            asset.ownerOrganizationId === input.ownerOrganizationId &&
            asset.status === 'ready' &&
            asset.scanStatus === 'clean'
        )
        .map(({ id }) => id)
    );
    const unavailable = assetIds.filter((id) => !readyIds.has(id));
    if (unavailable.length > 0) {
      throw new SiteInvariantError(
        'Every published asset must belong to the site and be clean and ready',
        'site_asset_not_public_ready'
      );
    }
  }

  const contentVersionIds = references.flatMap((reference) =>
    reference.referenceType === 'content_entry'
      ? [reference.contentEntryVersionId]
      : []
  );
  const contentValues = new Map<string, unknown>();
  if (contentVersionIds.length > 0) {
    const rows = await transaction
      .select({
        id: siteContentEntryVersions.id,
        value: siteContentEntryVersions.value,
        siteId: siteContentEntries.siteId,
        archivedAt: siteContentEntries.archivedAt,
      })
      .from(siteContentEntryVersions)
      .innerJoin(
        siteContentEntries,
        eq(siteContentEntries.id, siteContentEntryVersions.entryId)
      )
      .where(inArray(siteContentEntryVersions.id, contentVersionIds));
    for (const row of rows) {
      if (row.siteId === input.siteId && row.archivedAt === null) {
        contentValues.set(row.id, row.value);
      }
    }
    if (
      contentVersionIds.some((versionId) => !contentValues.has(versionId))
    ) {
      throw new SiteInvariantError(
        'A referenced content version is unavailable or belongs to another site',
        'site_content_reference_unavailable'
      );
    }
  }

  const packageVersionIds = references.flatMap((reference) =>
    reference.referenceType === 'governed_package'
      ? [reference.governedPackageVersionId]
      : []
  );
  if (packageVersionIds.length > 0) {
    const rows = await transaction
      .select({
        id: governedSitePackageVersions.id,
        status: governedSitePackages.status,
        ownerAgencyOrganizationId:
          governedSitePackages.ownerAgencyOrganizationId,
      })
      .from(governedSitePackageVersions)
      .innerJoin(
        governedSitePackages,
        eq(
          governedSitePackages.id,
          governedSitePackageVersions.packageId
        )
      )
      .where(inArray(governedSitePackageVersions.id, packageVersionIds));
    const allowedAgencyIds = new Set<string>();
    if (input.siteType === 'agency') {
      allowedAgencyIds.add(input.ownerOrganizationId);
    } else {
      const now = new Date();
      const relationships = await transaction
        .select({
          ownerAgencyOrganizationId:
            organizationRelationships.parentOrganizationId,
        })
        .from(organizationRelationships)
        .where(
          and(
            eq(
              organizationRelationships.childOrganizationId,
              input.ownerOrganizationId
            ),
            eq(organizationRelationships.type, 'governs'),
            eq(organizationRelationships.status, 'active'),
            lte(organizationRelationships.validFrom, now),
            or(
              isNull(organizationRelationships.validUntil),
              gt(organizationRelationships.validUntil, now)
            )
          )
        );
      relationships.forEach(({ ownerAgencyOrganizationId }) =>
        allowedAgencyIds.add(ownerAgencyOrganizationId)
      );
    }
    const activeIds = new Set(
      rows
        .filter(
          ({ status, ownerAgencyOrganizationId }) =>
            status === 'active' &&
            allowedAgencyIds.has(ownerAgencyOrganizationId)
        )
        .map(({ id }) => id)
    );
    if (packageVersionIds.some((id) => !activeIds.has(id))) {
      throw new SiteInvariantError(
        'A governed content package is unavailable',
        'site_governed_package_unavailable'
      );
    }
  }

  const bindingResolutions: Record<string, BindingResolution> = {};
  for (const page of input.document.pages) {
    for (const section of page.sections) {
      for (const [bindingKey, binding] of Object.entries(
        section.bindings ?? {}
      )) {
        if (!input.bindingResolver) {
          throw new SiteInvariantError(
            `The ${binding.type} public binding adapter is unavailable`,
            'site_binding_adapter_unavailable'
          );
        }
        bindingResolutions[
          `${page.id}:${section.id}:${bindingKey}`
        ] = await input.bindingResolver.resolve(transaction, {
          ownerOrganizationId: input.ownerOrganizationId,
          siteId: input.siteId,
          siteType: input.siteType,
          pageId: page.id,
          sectionId: section.id,
          bindingKey,
          binding,
        });
      }
    }
  }

  const programPresentation =
    input.siteType === 'distributor' &&
    input.bindingResolver?.resolveProgramPresentation
      ? await input.bindingResolver.resolveProgramPresentation(transaction, {
          ownerOrganizationId: input.ownerOrganizationId,
          siteId: input.siteId,
          siteType: input.siteType,
        })
      : undefined;
  const resolvedDocument = replaceLibraryValues(
    input.document,
    contentValues
  ) as SiteDocument;
  return {
    references,
    resolvedDocument,
    bindingResolutions,
    programPresentation,
  };
}

export async function currentSitePublishingPolicy(
  transaction: DatabaseTransaction,
  organizationId: string,
  now: Date
) {
  const rows = await transaction
    .select()
    .from(sitePublishingPolicies)
    .where(
      and(
        eq(sitePublishingPolicies.organizationId, organizationId),
        lte(sitePublishingPolicies.validFrom, now),
        or(
          isNull(sitePublishingPolicies.validUntil),
          gt(sitePublishingPolicies.validUntil, now)
        )
      )
    )
    .orderBy(desc(sitePublishingPolicies.versionNumber))
    .limit(1);
  const policy = rows[0];
  if (!policy) {
    throw new SiteInvariantError(
      'No active site publishing policy exists',
      'site_publishing_policy_missing'
    );
  }
  return policy;
}

async function loadVersion(
  transaction: DatabaseTransaction,
  siteId: string,
  versionId: string
) {
  const rows = await transaction
    .select()
    .from(siteVersions)
    .where(
      and(
        eq(siteVersions.id, versionId),
        eq(siteVersions.siteId, siteId)
      )
    )
    .limit(1);
  if (!rows[0]) {
    throw new SiteInvariantError(
      'The site version was not found',
      'site_version_not_found'
    );
  }
  return rows[0];
}

export async function enqueuePublicationInvalidation(
  transaction: DatabaseTransaction,
  input: {
    siteId: string;
    versionId: string;
    ownerOrganizationId: string;
  }
) {
  await enqueueOutboxJob(transaction, {
    type: 'sites.publication.invalidate',
    schemaVersion: 1,
    aggregateType: 'site',
    aggregateId: input.siteId,
    organizationId: input.ownerOrganizationId,
    payload: { versionId: input.versionId },
    idempotencyKey: `sites.publication.invalidate:${input.versionId}`,
  });
}

export async function enqueueSiteResolutionInvalidation(
  transaction: DatabaseTransaction,
  input: {
    siteId: string;
    ownerOrganizationId: string;
    reason: 'route' | 'domain' | 'status';
    changeId: string;
  }
) {
  await enqueueOutboxJob(transaction, {
    type: 'sites.publication.invalidate',
    schemaVersion: 1,
    aggregateType: 'site',
    aggregateId: input.siteId,
    organizationId: input.ownerOrganizationId,
    payload: { reason: input.reason },
    idempotencyKey: `sites.publication.invalidate:${input.reason}:${input.changeId}`,
  });
}

export async function publishSiteDraft(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    expectedDraftRevision: number;
    reason?: string;
    requestId: string;
    idempotencyKey: string;
    bindingResolver?: PublicBindingResolver;
  }
): Promise<PublishSiteResult> {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'publish'),
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.ownerOrganizationId,
        operation: 'sites.publish',
        key: input.idempotencyKey,
        request: {
          siteId: input.siteId,
          siteType: input.siteType,
          expectedDraftRevision: input.expectedDraftRevision,
          reason: input.reason ?? null,
        },
        expiresAt: new Date(Date.now() + idempotencyWindowMs),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed' || !claim.resourceId) {
          throw new SiteInvariantError(
            'The stored publication result is incomplete',
            'site_publication_replay_incomplete'
          );
        }
        const version = await loadVersion(
          transaction,
          input.siteId,
          claim.resourceId
        );
        return { version: serializeSiteVersion(version), replayed: true };
      }

      if (
        context.selectedOrganization.id !== input.ownerOrganizationId ||
        context.selectedOrganization.type !==
          (input.siteType === 'agency' ? 'partner' : 'distributor')
      ) {
        throw new SiteInvariantError(
          'The site type does not match the selected organization',
          'site_owner_type_mismatch'
        );
      }
      const siteRows = await transaction
        .select()
        .from(sites)
        .where(
          and(
            eq(sites.id, input.siteId),
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, input.siteType)
          )
        )
        .limit(1)
        .for('update');
      const site = siteRows[0];
      if (!site) {
        throw new SiteInvariantError('The site was not found', 'site_not_found');
      }
      if (site.status === 'archived' || site.status === 'suspended') {
        throw new SiteInvariantError(
          'Only draft or active sites can be published',
          'site_not_publishable'
        );
      }

      const draftRows = await transaction
        .select()
        .from(siteDrafts)
        .where(eq(siteDrafts.siteId, site.id))
        .limit(1)
        .for('update');
      const draft = draftRows[0];
      if (!draft) {
        throw new SiteInvariantError(
          'The site draft was not found',
          'site_draft_not_found'
        );
      }
      if (draft.revision !== input.expectedDraftRevision) {
        throw new SiteInvariantError(
          'The draft changed after publication was requested',
          'site_revision_conflict'
        );
      }
      const now = new Date();
      const policy = await currentSitePublishingPolicy(
        transaction,
        input.ownerOrganizationId,
        now
      );
      const latestRows = await transaction
        .select({ versionNumber: siteVersions.versionNumber })
        .from(siteVersions)
        .where(eq(siteVersions.siteId, site.id))
        .orderBy(desc(siteVersions.versionNumber))
        .limit(1);
      const versionNumber = (latestRows[0]?.versionNumber ?? 0) + 1;
      let versionId: string;
      let bundle: PublishedSiteBundle;
      let references: ExtractedSiteReference[];
      let moderationSubmissionId: string | undefined;

      if (policy.mode === 'direct') {
        const document = requirePublishableSiteDocument(
          input.siteType,
          draft.document
        );
        const resolved = await resolvePublicationDependencies(transaction, {
          siteId: site.id,
          ownerOrganizationId: site.ownerOrganizationId,
          siteType: site.siteType,
          document,
          bindingResolver: input.bindingResolver,
        });
        versionId = crypto.randomUUID();
        bundle = await compileSiteBundle({
          siteId: site.id,
          ownerOrganizationId: site.ownerOrganizationId,
          siteType: site.siteType,
          versionId,
          versionNumber,
          compiledAt: now.toISOString(),
          document: resolved.resolvedDocument,
          preset:
            site.presetKey && site.presetVersion
              ? { key: site.presetKey, version: site.presetVersion }
              : undefined,
          sourceDraftId: draft.id,
          sourceDraftRevision: draft.revision,
          moderationPolicyVersionId: policy.id,
          bindingResolutions: resolved.bindingResolutions,
          programPresentation: resolved.programPresentation,
        });
        references = resolved.references;
      } else {
        if (
          input.siteType !== 'distributor' ||
          site.publicationStatus !== 'approved'
        ) {
          throw new SiteInvariantError(
            'This site requires Agency approval before publication',
            'site_moderation_required'
          );
        }
        const approvedRows = await transaction
          .select()
          .from(siteModerationSubmissions)
          .where(
            and(
              eq(siteModerationSubmissions.siteId, site.id),
              eq(siteModerationSubmissions.status, 'approved')
            )
          )
          .orderBy(desc(siteModerationSubmissions.decidedAt))
          .limit(10)
          .for('update');
        const approved = approvedRows.find(
          (candidate) =>
            candidate.approvedBundle &&
            supportsCompiledBundle(candidate.approvedBundle)
        );
        if (
          !approved?.approvedBundle ||
          !supportsCompiledBundle(approved.approvedBundle) ||
          approved.policyId !== policy.id ||
          approved.approvedBundle.siteId !== site.id ||
          approved.approvedBundle.ownerOrganizationId !==
            site.ownerOrganizationId ||
          approved.approvedBundle.siteType !== 'distributor' ||
          approved.approvedBundle.versionNumber !== versionNumber
        ) {
          throw new SiteInvariantError(
            'The approved site release is unavailable or stale',
            'site_approved_release_unavailable'
          );
        }
        bundle = approved.approvedBundle;
        versionId = bundle.versionId;
        moderationSubmissionId = approved.id;
        references = extractSiteReferences(
          requirePublishableSiteDocument('distributor', approved.snapshot)
        );
      }

      await ensureDefaultSitePlatformRoute(transaction, {
        siteId: site.id,
        ownerOrganizationId: site.ownerOrganizationId,
        userId: input.userId,
        now,
      });
      const nextPublicationStatus =
        moderationSubmissionId &&
        draft.revision !== bundle.provenance.sourceDraftRevision
          ? 'changes_pending'
          : 'published';

      if (site.publishedVersionId) {
        const current = await loadVersion(
          transaction,
          site.id,
          site.publishedVersionId
        );
        if (
          current.contentHash === bundle.contentHash &&
          current.sourceDraftRevision ===
            bundle.provenance.sourceDraftRevision
        ) {
          await transaction
            .update(sites)
            .set({
              status: 'active',
              publicationStatus: nextPublicationStatus,
              updatedAt: now,
              updatedByUserId: input.userId,
            })
            .where(eq(sites.id, site.id));
          await enqueueSiteThumbnailCapture(transaction, {
            siteId: site.id,
            versionId: current.id,
            ownerOrganizationId: site.ownerOrganizationId,
          });
          await completeIdempotencyKey(transaction, {
            id: claim.id,
            state: 'completed',
            responseStatus: 200,
            resourceType: 'site_version',
            resourceId: current.id,
            responseEnvelope: {
              siteId: site.id,
              versionId: current.id,
              versionNumber: current.versionNumber,
              noChange: true,
            },
          });
          return { version: serializeSiteVersion(current), replayed: true };
        }
      }

      const created = await transaction
        .insert(siteVersions)
        .values({
          id: versionId,
          siteId: site.id,
          versionNumber,
          sourceDraftId: bundle.provenance.sourceDraftId,
          sourceDraftRevision: bundle.provenance.sourceDraftRevision,
          schemaVersion: bundle.schemaVersion,
          contentHash: bundle.contentHash,
          bundle,
          publishReason: input.reason?.trim() || null,
          createdAt: now,
          createdByUserId: input.userId,
          publishedAt: now,
        })
        .returning();
      if (references.length > 0) {
        await transaction.insert(siteReferenceUsages).values(
          references.map((reference) =>
            publicationReferenceValues(site.id, versionId, reference)
          )
        );
      }
      await transaction
        .update(sites)
        .set({
          status: 'active',
          publicationStatus: nextPublicationStatus,
          publishedVersionId: versionId,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(sites.id, site.id));
      await enqueuePublicationInvalidation(transaction, {
        siteId: site.id,
        versionId,
        ownerOrganizationId: site.ownerOrganizationId,
      });
      await enqueueSiteThumbnailCapture(transaction, {
        siteId: site.id,
        versionId,
        ownerOrganizationId: site.ownerOrganizationId,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'site_version',
        targetId: versionId,
        action: 'site.published',
        requestId: input.requestId,
        beforeMetadata: {
          publishedVersionId: site.publishedVersionId,
          publicationStatus: site.publicationStatus,
        },
        afterMetadata: {
          versionNumber,
          sourceDraftRevision: bundle.provenance.sourceDraftRevision,
          contentHash: bundle.contentHash,
          policyId: policy.id,
          ...(moderationSubmissionId
            ? { moderationSubmissionId }
            : {}),
        },
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 201,
        resourceType: 'site_version',
        resourceId: versionId,
        responseEnvelope: {
          siteId: site.id,
          versionId,
          versionNumber,
        },
      });
      return {
        version: serializeSiteVersion(created[0]!),
        replayed: false,
      };
    }
  );
}

export async function listSiteVersions(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    requestId: string;
    limit?: number;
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
      const siteRows = await transaction
        .select({ id: sites.id })
        .from(sites)
        .where(
          and(
            eq(sites.id, input.siteId),
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, input.siteType)
          )
        )
        .limit(1);
      if (!siteRows[0]) {
        throw new SiteInvariantError('The site was not found', 'site_not_found');
      }
      const rows = await transaction
        .select()
        .from(siteVersions)
        .where(eq(siteVersions.siteId, input.siteId))
        .orderBy(desc(siteVersions.versionNumber))
        .limit(Math.min(Math.max(input.limit ?? 50, 1), 100));
      return rows.map(serializeSiteVersion);
    }
  );
}

export async function getSiteVersion(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    versionId: string;
    requestId: string;
  }
) {
  const versions = await listSiteVersions(database, {
    userId: input.userId,
    ownerOrganizationId: input.ownerOrganizationId,
    siteType: input.siteType,
    siteId: input.siteId,
    requestId: input.requestId,
    limit: 100,
  });
  const version = versions.find(({ id }) => id === input.versionId);
  if (!version) {
    throw new SiteInvariantError(
      'The site version was not found',
      'site_version_not_found'
    );
  }
  return version;
}

export function siteDocumentFromBundle(
  bundle: PublishedSiteBundle
): SiteDocument {
  const pages: SitePage[] = Object.values(bundle.pagesByPath).map(
    (compiledPage) => {
      const page = { ...compiledPage };
      delete (page as Partial<typeof compiledPage>).canonicalPath;
      delete (page as Partial<typeof compiledPage>).metadata;
      return page;
    }
  );
  return {
    schemaVersion: bundle.schemaVersion as 1,
    theme: bundle.theme,
    navigation: bundle.navigation,
    seo: {
      ...(bundle.metadataManifest.titleTemplate
        ? { titleTemplate: bundle.metadataManifest.titleTemplate }
        : {}),
      ...(bundle.metadataManifest.defaultDescription
        ? {
            defaultDescription:
              bundle.metadataManifest.defaultDescription,
          }
        : {}),
      ...(bundle.metadataManifest.defaultSocialImage
        ? {
            defaultSocialImage:
              bundle.metadataManifest.defaultSocialImage,
          }
        : {}),
    },
    pages,
    footer: bundle.footer,
    fieldOwnership: bundle.contentProvenance,
  };
}

export async function rollbackSiteVersion(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    targetVersionId: string;
    expectedDraftRevision: number;
    reason: string;
    requestId: string;
    idempotencyKey: string;
    bindingResolver?: PublicBindingResolver;
  }
): Promise<PublishSiteResult> {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'rollback'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.ownerOrganizationId,
        operation: 'sites.rollback',
        key: input.idempotencyKey,
        request: {
          siteId: input.siteId,
          targetVersionId: input.targetVersionId,
          expectedDraftRevision: input.expectedDraftRevision,
          reason: input.reason,
        },
        expiresAt: new Date(Date.now() + idempotencyWindowMs),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed' || !claim.resourceId) {
          throw new SiteInvariantError(
            'The stored rollback result is incomplete',
            'site_rollback_replay_incomplete'
          );
        }
        return {
          version: serializeSiteVersion(
            await loadVersion(transaction, input.siteId, claim.resourceId)
          ),
          replayed: true,
        };
      }

      const siteRows = await transaction
        .select()
        .from(sites)
        .where(
          and(
            eq(sites.id, input.siteId),
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, input.siteType)
          )
        )
        .limit(1)
        .for('update');
      const site = siteRows[0];
      if (!site?.publishedVersionId) {
        throw new SiteInvariantError(
          'Only a published site can be rolled back',
          'site_rollback_unavailable'
        );
      }
      const target = await loadVersion(
        transaction,
        site.id,
        input.targetVersionId
      );
      if (!supportsCompiledBundle(target.bundle)) {
        throw new SiteInvariantError(
          'The selected version uses an unsupported renderer contract',
          'site_version_unsupported'
        );
      }
      const draftRows = await transaction
        .select()
        .from(siteDrafts)
        .where(eq(siteDrafts.siteId, site.id))
        .limit(1)
        .for('update');
      const draft = draftRows[0];
      if (!draft || draft.revision !== input.expectedDraftRevision) {
        throw new SiteInvariantError(
          'The draft changed after rollback was requested',
          'site_revision_conflict'
        );
      }
      const now = new Date();
      const policy = await currentSitePublishingPolicy(
        transaction,
        input.ownerOrganizationId,
        now
      );
      if (policy.mode !== 'direct') {
        throw new SiteInvariantError(
          'This rollback requires Agency approval',
          'site_moderation_required'
        );
      }
      const document = requirePublishableSiteDocument(
        input.siteType,
        siteDocumentFromBundle(target.bundle)
      );
      const resolved = await resolvePublicationDependencies(transaction, {
        siteId: site.id,
        ownerOrganizationId: site.ownerOrganizationId,
        siteType: site.siteType,
        document,
        bindingResolver: input.bindingResolver,
      });
      const latestRows = await transaction
        .select({ versionNumber: siteVersions.versionNumber })
        .from(siteVersions)
        .where(eq(siteVersions.siteId, site.id))
        .orderBy(desc(siteVersions.versionNumber))
        .limit(1);
      const versionNumber = latestRows[0]!.versionNumber + 1;
      const draftRevision = draft.revision + 1;
      const versionId = crypto.randomUUID();
      const bundle = await compileSiteBundle({
        siteId: site.id,
        ownerOrganizationId: site.ownerOrganizationId,
        siteType: site.siteType,
        versionId,
        versionNumber,
        compiledAt: now.toISOString(),
        document: resolved.resolvedDocument,
        preset: target.bundle.provenance.preset,
        sourceDraftId: draft.id,
        sourceDraftRevision: draftRevision,
        moderationPolicyVersionId: policy.id,
        rollbackOfVersionId: target.id,
        bindingResolutions: resolved.bindingResolutions,
        programPresentation: target.bundle.programPresentation,
      });
      const draftContentHash = await canonicalSha256(document);
      await transaction
        .update(siteDrafts)
        .set({
          revision: draftRevision,
          schemaVersion: document.schemaVersion,
          contentHash: draftContentHash,
          document,
          basedOnPublishedVersionId: target.id,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(siteDrafts.id, draft.id));
      await transaction
        .delete(siteReferenceUsages)
        .where(eq(siteReferenceUsages.draftId, draft.id));
      const created = await transaction
        .insert(siteVersions)
        .values({
          id: versionId,
          siteId: site.id,
          versionNumber,
          sourceDraftId: draft.id,
          sourceDraftRevision: draftRevision,
          schemaVersion: bundle.schemaVersion,
          contentHash: bundle.contentHash,
          bundle,
          publishReason: input.reason.trim(),
          rollbackOfVersionId: target.id,
          createdAt: now,
          createdByUserId: input.userId,
          publishedAt: now,
        })
        .returning();
      if (resolved.references.length > 0) {
        await transaction.insert(siteReferenceUsages).values([
          ...resolved.references.map((reference) => ({
            ...publicationReferenceValues(site.id, versionId, reference),
          })),
          ...resolved.references.map((reference) => ({
            ...publicationReferenceValues(site.id, versionId, reference),
            versionId: null,
            draftId: draft.id,
          })),
        ]);
      }
      await transaction
        .update(sites)
        .set({
          status: 'active',
          publicationStatus: 'published',
          publishedVersionId: versionId,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(sites.id, site.id));
      await enqueuePublicationInvalidation(transaction, {
        siteId: site.id,
        versionId,
        ownerOrganizationId: site.ownerOrganizationId,
      });
      await enqueueSiteThumbnailCapture(transaction, {
        siteId: site.id,
        versionId,
        ownerOrganizationId: site.ownerOrganizationId,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'site_version',
        targetId: versionId,
        action: 'site.rolled_back',
        requestId: input.requestId,
        beforeMetadata: {
          publishedVersionId: site.publishedVersionId,
          draftRevision: draft.revision,
        },
        afterMetadata: {
          rollbackOfVersionId: target.id,
          versionNumber,
          draftRevision,
          contentHash: bundle.contentHash,
        },
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 201,
        resourceType: 'site_version',
        resourceId: versionId,
        responseEnvelope: {
          siteId: site.id,
          versionId,
          versionNumber,
          rollbackOfVersionId: target.id,
        },
      });
      return {
        version: serializeSiteVersion(created[0]!),
        replayed: false,
      };
    }
  );
}
