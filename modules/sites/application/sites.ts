import { and, eq } from 'drizzle-orm';
import type {
  Database,
  DatabaseTransaction,
} from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import type { RequestContext } from '@/modules/identity-access/domain/authorization';
import { canonicalSha256 } from '@/platform/idempotency';
import {
  materializeSitePreset,
  sitePresets,
  type SitePreset,
} from '../domain/presets';
import {
  requireValidSiteDocument,
  siteCapabilityProfiles,
} from '../domain/registry';
import { assertGovernedFieldOwnershipTransition } from '../domain/governed-package';
import type {
  SiteDocument,
  SiteType,
} from '../domain/site-document';
import {
  siteDrafts,
  sitePublishingPolicies,
  siteReferenceUsages,
  sites,
} from '../infrastructure/db/schema';
import {
  extractSiteReferences,
  type ExtractedSiteReference,
} from './references';

export class SiteInvariantError extends Error {
  constructor(
    message = 'The site operation conflicts with current state',
    public readonly code = 'site_conflict'
  ) {
    super(message);
    this.name = 'SiteInvariantError';
  }
}

function organizationTypeForSiteType(siteType: SiteType) {
  return siteType === 'agency' ? 'partner' : 'distributor';
}

function permissionFor(
  siteType: SiteType,
  operation:
    | 'read'
    | 'write'
    | 'preview'
    | 'submit'
    | 'publish'
    | 'rollback'
    | 'assets'
    | 'routes'
    | 'domains'
) {
  if (siteType === 'agency') {
    const key = {
      read: 'partner.sites.read',
      write: 'partner.sites.write',
      preview: 'partner.sites.preview',
      submit: 'partner.sites.publish',
      publish: 'partner.sites.publish',
      rollback: 'partner.sites.rollback',
      assets: 'partner.sites.assets.manage',
      routes: 'partner.sites.routes.manage',
      domains: 'partner.sites.domains.manage',
    } as const;
    return key[operation];
  }
  const key = {
    read: 'distributor.sites.read',
    write: 'distributor.sites.write',
    preview: 'distributor.sites.preview',
    submit: 'distributor.sites.submit',
    publish: 'distributor.sites.publish',
    rollback: 'distributor.sites.rollback',
    assets: 'distributor.sites.assets.manage',
    routes: 'distributor.sites.routes.manage',
    domains: 'distributor.sites.domains.manage',
  } as const;
  return key[operation];
}

function assertSiteContext(context: RequestContext, siteType: SiteType) {
  if (
    context.selectedOrganization.type !==
    organizationTypeForSiteType(siteType)
  ) {
    throw new SiteInvariantError(
      'The site type does not match the selected organization',
      'site_owner_type_mismatch'
    );
  }
}

function presetFor(siteType: SiteType, presetKey?: string): SitePreset {
  const profile = siteCapabilityProfiles[siteType];
  const key = presetKey ?? profile.defaultPresetKey;
  const preset = sitePresets[key as keyof typeof sitePresets];
  if (!preset || preset.siteType !== siteType || preset.status !== 'active') {
    throw new SiteInvariantError(
      'The site preset is unavailable or incompatible',
      'site_preset_invalid'
    );
  }
  return preset;
}

function referenceValues(
  siteId: string,
  draftId: string,
  reference: ExtractedSiteReference
) {
  return {
    siteId,
    draftId,
    versionId: null,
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

async function replaceDraftReferenceUsages(
  transaction: DatabaseTransaction,
  input: {
    siteId: string;
    draftId: string;
    document: SiteDocument;
  }
) {
  await transaction
    .delete(siteReferenceUsages)
    .where(eq(siteReferenceUsages.draftId, input.draftId));
  const references = extractSiteReferences(input.document);
  if (references.length > 0) {
    await transaction.insert(siteReferenceUsages).values(
      references.map((reference) =>
        referenceValues(input.siteId, input.draftId, reference)
      )
    );
  }
}

export async function createSite(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    presetKey?: string;
    signupHandoffUrl?: string;
    requestId: string;
  }
) {
  const preset = presetFor(input.siteType, input.presetKey);
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: permissionFor(input.siteType, 'write'),
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      assertSiteContext(context, input.siteType);
      const existing = await transaction
        .select({
          id: sites.id,
          siteType: sites.siteType,
          presetKey: sites.presetKey,
        })
        .from(sites)
        .where(
          and(
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, input.siteType)
          )
        )
        .limit(1);
      if (existing[0]) {
        if (existing[0].presetKey !== preset.key) {
          throw new SiteInvariantError(
            'A site already exists with a different preset',
            'site_already_exists'
          );
        }
        return loadSiteRecord(transaction, existing[0].id);
      }

      const document = materializeSitePreset(preset, {
        organizationName: context.selectedOrganization.name,
        signupHandoffUrl: input.signupHandoffUrl,
      });
      const contentHash = await canonicalSha256(document);
      const now = new Date();
      const profile = siteCapabilityProfiles[input.siteType];
      const createdSites = await transaction
        .insert(sites)
        .values({
          ownerOrganizationId: input.ownerOrganizationId,
          siteType: input.siteType,
          capabilityProfileKey: profile.key,
          capabilityProfileVersion: profile.version,
          presetKey: preset.key,
          presetVersion: preset.version,
          createdAt: now,
          createdByUserId: input.userId,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .returning({ id: sites.id });
      const siteId = createdSites[0]!.id;
      const createdDrafts = await transaction
        .insert(siteDrafts)
        .values({
          siteId,
          revision: 1,
          schemaVersion: document.schemaVersion,
          contentHash,
          document,
          createdAt: now,
          createdByUserId: input.userId,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .returning({ id: siteDrafts.id });
      const draftId = createdDrafts[0]!.id;
      await transaction.insert(sitePublishingPolicies).values({
        organizationId: input.ownerOrganizationId,
        versionNumber: 1,
        mode: input.siteType === 'agency' ? 'direct' : 'agency_approval',
        requireApprovalFor:
          input.siteType === 'agency'
            ? []
            : ['all_changes', 'legal', 'forms', 'navigation', 'domains'],
        createdAt: now,
        createdByUserId: input.userId,
      });
      await replaceDraftReferenceUsages(transaction, {
        siteId,
        draftId,
        document,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'site',
        targetId: siteId,
        action: 'site.created',
        requestId: input.requestId,
        afterMetadata: {
          siteType: input.siteType,
          presetKey: preset.key,
          presetVersion: preset.version,
          draftRevision: 1,
          contentHash,
        },
      });
      return loadSiteRecord(transaction, siteId);
    }
  );
}

export async function getSite(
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
      permissionKey: permissionFor(input.siteType, 'read'),
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      assertSiteContext(context, input.siteType);
      const result = await loadSiteRecord(transaction, input.siteId);
      if (
        result.ownerOrganizationId !== input.ownerOrganizationId ||
        result.siteType !== input.siteType
      ) {
        throw new SiteInvariantError(
          'The site was not found',
          'site_not_found'
        );
      }
      return result;
    }
  );
}

export async function getSiteForOwner(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: permissionFor(input.siteType, 'read'),
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      assertSiteContext(context, input.siteType);
      const rows = await transaction
        .select({ id: sites.id })
        .from(sites)
        .where(
          and(
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, input.siteType)
          )
        )
        .limit(1);
      if (!rows[0]) {
        throw new SiteInvariantError(
          'The site was not found',
          'site_not_found'
        );
      }
      return loadSiteRecord(transaction, rows[0].id);
    }
  );
}

export async function saveSiteDraft(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    expectedRevision: number;
    document: unknown;
    requestId: string;
    governanceAdoptionPackageId?: string;
  }
) {
  const document = requireValidSiteDocument(input.siteType, input.document);
  const contentHash = await canonicalSha256(document);
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: permissionFor(input.siteType, 'write'),
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      assertSiteContext(context, input.siteType);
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
      if (site.status === 'archived') {
        throw new SiteInvariantError(
          'Archived sites cannot be edited',
          'site_archived'
        );
      }
      const draftRows = await transaction
        .select()
        .from(siteDrafts)
        .where(eq(siteDrafts.siteId, input.siteId))
        .limit(1)
        .for('update');
      const draft = draftRows[0];
      if (!draft) {
        throw new SiteInvariantError(
          'The site draft was not found',
          'site_draft_not_found'
        );
      }
      if (
        draft.revision !== input.expectedRevision &&
        draft.contentHash === contentHash
      ) {
        return loadSiteRecord(transaction, input.siteId);
      }
      if (draft.revision !== input.expectedRevision) {
        throw new SiteInvariantError(
          'The draft changed after it was loaded',
          'site_revision_conflict'
        );
      }
      try {
        assertGovernedFieldOwnershipTransition(
          requireValidSiteDocument(input.siteType, draft.document),
          document,
          input.governanceAdoptionPackageId
            ? {
                adoptingPackageId:
                  input.governanceAdoptionPackageId,
              }
            : undefined
        );
      } catch {
        throw new SiteInvariantError(
          'Governed field ownership does not permit this draft change',
          'site_governed_field_change_forbidden'
        );
      }
      const revision = draft.revision + 1;
      const now = new Date();
      const changed = await transaction
        .update(siteDrafts)
        .set({
          revision,
          schemaVersion: document.schemaVersion,
          contentHash,
          document,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(
          and(
            eq(siteDrafts.id, draft.id),
            eq(siteDrafts.revision, input.expectedRevision)
          )
        )
        .returning({ id: siteDrafts.id });
      if (!changed[0]) {
        throw new SiteInvariantError(
          'The draft changed after it was loaded',
          'site_revision_conflict'
        );
      }
      await replaceDraftReferenceUsages(transaction, {
        siteId: site.id,
        draftId: draft.id,
        document,
      });
      await transaction
        .update(sites)
        .set({
          publicationStatus: site.publishedVersionId
            ? 'changes_pending'
            : site.publicationStatus,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(sites.id, site.id));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'site_draft',
        targetId: draft.id,
        action: 'site.draft_saved',
        requestId: input.requestId,
        beforeMetadata: {
          revision: draft.revision,
          contentHash: draft.contentHash,
        },
        afterMetadata: { revision, contentHash },
      });
      return loadSiteRecord(transaction, input.siteId);
    }
  );
}

async function loadSiteRecord(
  transaction: DatabaseTransaction,
  siteId: string
) {
  const rows = await transaction
    .select({
      id: sites.id,
      ownerOrganizationId: sites.ownerOrganizationId,
      siteType: sites.siteType,
      status: sites.status,
      publicationStatus: sites.publicationStatus,
      capabilityProfileKey: sites.capabilityProfileKey,
      capabilityProfileVersion: sites.capabilityProfileVersion,
      presetKey: sites.presetKey,
      presetVersion: sites.presetVersion,
      publishedVersionId: sites.publishedVersionId,
      updatedAt: sites.updatedAt,
      draftId: siteDrafts.id,
      draftRevision: siteDrafts.revision,
      draftSchemaVersion: siteDrafts.schemaVersion,
      draftContentHash: siteDrafts.contentHash,
      draftDocument: siteDrafts.document,
      draftUpdatedAt: siteDrafts.updatedAt,
      draftUpdatedByUserId: siteDrafts.updatedByUserId,
    })
    .from(sites)
    .innerJoin(siteDrafts, eq(siteDrafts.siteId, sites.id))
    .where(eq(sites.id, siteId))
    .limit(1);
  const row = rows[0];
  if (!row) {
    throw new SiteInvariantError('The site was not found', 'site_not_found');
  }
  return {
    id: row.id,
    ownerOrganizationId: row.ownerOrganizationId,
    siteType: row.siteType,
    status: row.status,
    publicationStatus: row.publicationStatus,
    capabilityProfile: {
      key: row.capabilityProfileKey,
      version: row.capabilityProfileVersion,
    },
    preset:
      row.presetKey && row.presetVersion
        ? { key: row.presetKey, version: row.presetVersion }
        : null,
    publishedVersionId: row.publishedVersionId,
    updatedAt: row.updatedAt.toISOString(),
    draft: {
      id: row.draftId,
      revision: row.draftRevision,
      schemaVersion: row.draftSchemaVersion,
      contentHash: row.draftContentHash,
      document: requireValidSiteDocument(row.siteType, row.draftDocument),
      updatedAt: row.draftUpdatedAt.toISOString(),
      updatedByUserId: row.draftUpdatedByUserId,
    },
  };
}

export const sitePermissionFor = permissionFor;
