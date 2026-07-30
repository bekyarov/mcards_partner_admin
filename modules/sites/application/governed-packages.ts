import {
  and,
  asc,
  eq,
  gt,
  isNull,
  lte,
  or,
} from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { organizationRelationships } from '@/modules/organizations/infrastructure/db/schema';
import { canonicalSha256 } from '@/platform/idempotency';
import {
  applyGovernedPackageDocument,
  governedSitePackageDocumentSchema,
  overrideGovernedField,
} from '../domain/governed-package';
import type { SiteDocument, SiteType } from '../domain/site-document';
import {
  governedSitePackageDrafts,
  governedSitePackages,
  governedSitePackageVersions,
} from '../infrastructure/db/schema';
import {
  getSite,
  saveSiteDraft,
  SiteInvariantError,
  sitePermissionFor,
} from './sites';

function permissionFor(
  actorSiteType: SiteType,
  operation: 'read' | 'write' | 'publish'
) {
  if (actorSiteType === 'agency') {
    return operation === 'publish'
      ? 'partner.sites.publish'
      : sitePermissionFor('agency', operation);
  }
  return sitePermissionFor(
    'distributor',
    operation === 'publish' ? 'write' : operation
  );
}

function serializeVersion(
  version: typeof governedSitePackageVersions.$inferSelect
) {
  return {
    id: version.id,
    packageId: version.packageId,
    versionNumber: version.versionNumber,
    sourceDraftRevision: version.sourceDraftRevision,
    schemaVersion: version.schemaVersion,
    contentHash: version.contentHash,
    value: version.value,
    publishedAt: version.publishedAt.toISOString(),
    publishedByUserId: version.publishedByUserId,
  };
}

function serializeDraft(
  draft: typeof governedSitePackageDrafts.$inferSelect
) {
  return {
    packageId: draft.packageId,
    revision: draft.revision,
    schemaVersion: draft.schemaVersion,
    contentHash: draft.contentHash,
    value: draft.value,
    updatedAt: draft.updatedAt.toISOString(),
    updatedByUserId: draft.updatedByUserId,
  };
}

function assertActorType(
  actual: string,
  expected: SiteType
) {
  if (
    (expected === 'agency' && actual !== 'partner') ||
    (expected === 'distributor' && actual !== 'distributor')
  ) {
    throw new SiteInvariantError(
      'The selected organization cannot perform this package operation',
      'site_owner_type_mismatch'
    );
  }
}

export async function listGovernedSitePackages(
  database: Database,
  input: {
    userId: string;
    selectedOrganizationId: string;
    actorSiteType: SiteType;
    ownerAgencyOrganizationId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.selectedOrganizationId,
      permissionKey: permissionFor(input.actorSiteType, 'read'),
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      assertActorType(context.selectedOrganization.type, input.actorSiteType);
      if (
        input.actorSiteType === 'agency' &&
        input.selectedOrganizationId !== input.ownerAgencyOrganizationId
      ) {
        throw new SiteInvariantError(
          'The governed package owner is outside the selected organization',
          'site_governed_package_not_found'
        );
      }
      const rows = await transaction
        .select({
          package: governedSitePackages,
          currentVersion: governedSitePackageVersions,
          draft: governedSitePackageDrafts,
        })
        .from(governedSitePackages)
        .leftJoin(
          governedSitePackageVersions,
          eq(
            governedSitePackageVersions.id,
            governedSitePackages.currentVersionId
          )
        )
        .leftJoin(
          governedSitePackageDrafts,
          eq(
            governedSitePackageDrafts.packageId,
            governedSitePackages.id
          )
        )
        .where(
          and(
            eq(
              governedSitePackages.ownerAgencyOrganizationId,
              input.ownerAgencyOrganizationId
            ),
            eq(governedSitePackages.status, 'active')
          )
        )
        .orderBy(asc(governedSitePackages.name));
      return rows.map(({ package: record, currentVersion, draft }) => ({
        id: record.id,
        ownerAgencyOrganizationId: record.ownerAgencyOrganizationId,
        name: record.name,
        status: record.status,
        currentVersion: currentVersion
          ? serializeVersion(currentVersion)
          : null,
        draft:
          input.actorSiteType === 'agency' && draft
            ? serializeDraft(draft)
            : undefined,
      }));
    }
  );
}

export async function createGovernedSitePackage(
  database: Database,
  input: {
    userId: string;
    ownerAgencyOrganizationId: string;
    name: string;
    document: unknown;
    requestId: string;
  }
) {
  const name = input.name.trim();
  if (!name || name.length > 160) {
    throw new SiteInvariantError(
      'Governed package names must be between 1 and 160 characters',
      'site_governed_package_name_invalid'
    );
  }
  const document = governedSitePackageDocumentSchema.parse(input.document);
  const contentHash = await canonicalSha256(document);
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerAgencyOrganizationId,
      permissionKey: permissionFor('agency', 'write'),
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      assertActorType(context.selectedOrganization.type, 'agency');
      const now = new Date();
      const packages = await transaction
        .insert(governedSitePackages)
        .values({
          ownerAgencyOrganizationId:
            input.ownerAgencyOrganizationId,
          name,
          status: 'active',
          createdAt: now,
          createdByUserId: input.userId,
        })
        .returning();
      const packageRecord = packages[0]!;
      const drafts = await transaction
        .insert(governedSitePackageDrafts)
        .values({
          packageId: packageRecord.id,
          revision: 1,
          schemaVersion: 1,
          contentHash,
          value: document,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .returning();
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerAgencyOrganizationId,
        targetType: 'governed_site_package',
        targetId: packageRecord.id,
        action: 'site.governed_package_created',
        requestId: input.requestId,
        afterMetadata: { name, revision: 1, contentHash },
      });
      return {
        id: packageRecord.id,
        ownerAgencyOrganizationId:
          packageRecord.ownerAgencyOrganizationId,
        name: packageRecord.name,
        status: packageRecord.status,
        currentVersion: null,
        draft: serializeDraft(drafts[0]!),
      };
    }
  );
}

export async function saveGovernedSitePackageDraft(
  database: Database,
  input: {
    userId: string;
    ownerAgencyOrganizationId: string;
    packageId: string;
    expectedRevision: number;
    document: unknown;
    requestId: string;
  }
) {
  const document = governedSitePackageDocumentSchema.parse(input.document);
  const contentHash = await canonicalSha256(document);
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerAgencyOrganizationId,
      permissionKey: permissionFor('agency', 'write'),
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      assertActorType(context.selectedOrganization.type, 'agency');
      const rows = await transaction
        .select({
          package: governedSitePackages,
          draft: governedSitePackageDrafts,
        })
        .from(governedSitePackages)
        .innerJoin(
          governedSitePackageDrafts,
          eq(
            governedSitePackageDrafts.packageId,
            governedSitePackages.id
          )
        )
        .where(
          and(
            eq(governedSitePackages.id, input.packageId),
            eq(
              governedSitePackages.ownerAgencyOrganizationId,
              input.ownerAgencyOrganizationId
            ),
            eq(governedSitePackages.status, 'active')
          )
        )
        .limit(1)
        .for('update');
      const row = rows[0];
      if (!row) {
        throw new SiteInvariantError(
          'The governed package was not found',
          'site_governed_package_not_found'
        );
      }
      if (row.draft.revision !== input.expectedRevision) {
        throw new SiteInvariantError(
          'The governed package changed after it was loaded',
          'site_governed_package_revision_conflict'
        );
      }
      if (row.draft.contentHash === contentHash) {
        return serializeDraft(row.draft);
      }
      const now = new Date();
      const drafts = await transaction
        .update(governedSitePackageDrafts)
        .set({
          revision: row.draft.revision + 1,
          schemaVersion: 1,
          contentHash,
          value: document,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(
          and(
            eq(
              governedSitePackageDrafts.packageId,
              input.packageId
            ),
            eq(
              governedSitePackageDrafts.revision,
              input.expectedRevision
            )
          )
        )
        .returning();
      if (!drafts[0]) {
        throw new SiteInvariantError(
          'The governed package changed after it was loaded',
          'site_governed_package_revision_conflict'
        );
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerAgencyOrganizationId,
        targetType: 'governed_site_package',
        targetId: input.packageId,
        action: 'site.governed_package_draft_saved',
        requestId: input.requestId,
        beforeMetadata: {
          revision: row.draft.revision,
          contentHash: row.draft.contentHash,
        },
        afterMetadata: {
          revision: drafts[0].revision,
          contentHash,
        },
      });
      return serializeDraft(drafts[0]);
    }
  );
}

export async function publishGovernedSitePackage(
  database: Database,
  input: {
    userId: string;
    ownerAgencyOrganizationId: string;
    packageId: string;
    expectedDraftRevision: number;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerAgencyOrganizationId,
      permissionKey: permissionFor('agency', 'publish'),
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      assertActorType(context.selectedOrganization.type, 'agency');
      const rows = await transaction
        .select({
          package: governedSitePackages,
          draft: governedSitePackageDrafts,
        })
        .from(governedSitePackages)
        .innerJoin(
          governedSitePackageDrafts,
          eq(
            governedSitePackageDrafts.packageId,
            governedSitePackages.id
          )
        )
        .where(
          and(
            eq(governedSitePackages.id, input.packageId),
            eq(
              governedSitePackages.ownerAgencyOrganizationId,
              input.ownerAgencyOrganizationId
            ),
            eq(governedSitePackages.status, 'active')
          )
        )
        .limit(1)
        .for('update');
      const row = rows[0];
      if (!row) {
        throw new SiteInvariantError(
          'The governed package was not found',
          'site_governed_package_not_found'
        );
      }
      if (row.draft.revision !== input.expectedDraftRevision) {
        throw new SiteInvariantError(
          'The governed package changed after it was loaded',
          'site_governed_package_revision_conflict'
        );
      }
      const currentRows = row.package.currentVersionId
        ? await transaction
            .select()
            .from(governedSitePackageVersions)
            .where(
              eq(
                governedSitePackageVersions.id,
                row.package.currentVersionId
              )
            )
            .limit(1)
        : [];
      const current = currentRows[0];
      if (
        current?.sourceDraftRevision === row.draft.revision &&
        current.contentHash === row.draft.contentHash
      ) {
        return serializeVersion(current);
      }
      const now = new Date();
      const versions = await transaction
        .insert(governedSitePackageVersions)
        .values({
          packageId: input.packageId,
          versionNumber: (current?.versionNumber ?? 0) + 1,
          sourceDraftRevision: row.draft.revision,
          schemaVersion: row.draft.schemaVersion,
          contentHash: row.draft.contentHash,
          value: row.draft.value,
          publishedAt: now,
          publishedByUserId: input.userId,
        })
        .returning();
      const version = versions[0]!;
      await transaction
        .update(governedSitePackages)
        .set({ currentVersionId: version.id })
        .where(eq(governedSitePackages.id, input.packageId));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerAgencyOrganizationId,
        targetType: 'governed_site_package',
        targetId: input.packageId,
        action: 'site.governed_package_published',
        requestId: input.requestId,
        afterMetadata: {
          versionId: version.id,
          versionNumber: version.versionNumber,
          sourceDraftRevision: version.sourceDraftRevision,
          contentHash: version.contentHash,
        },
      });
      return serializeVersion(version);
    }
  );
}

async function loadGovernedVersionForDistributor(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    ownerAgencyOrganizationId: string;
    packageId: string;
    packageVersionId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: permissionFor('distributor', 'read'),
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      assertActorType(context.selectedOrganization.type, 'distributor');
      const now = new Date();
      const relationshipRows = await transaction
        .select({ id: organizationRelationships.id })
        .from(organizationRelationships)
        .where(
          and(
            eq(
              organizationRelationships.parentOrganizationId,
              input.ownerAgencyOrganizationId
            ),
            eq(
              organizationRelationships.childOrganizationId,
              input.distributorOrganizationId
            ),
            eq(organizationRelationships.type, 'governs'),
            eq(organizationRelationships.status, 'active'),
            lte(organizationRelationships.validFrom, now),
            or(
              isNull(organizationRelationships.validUntil),
              gt(organizationRelationships.validUntil, now)
            )
          )
        )
        .limit(1);
      if (!relationshipRows[0]) {
        throw new SiteInvariantError(
          'The governed package was not found',
          'site_governed_package_not_found'
        );
      }
      const rows = await transaction
        .select({
          packageId: governedSitePackages.id,
          versionId: governedSitePackageVersions.id,
          value: governedSitePackageVersions.value,
        })
        .from(governedSitePackageVersions)
        .innerJoin(
          governedSitePackages,
          eq(
            governedSitePackages.id,
            governedSitePackageVersions.packageId
          )
        )
        .where(
          and(
            eq(governedSitePackages.id, input.packageId),
            eq(
              governedSitePackages.ownerAgencyOrganizationId,
              input.ownerAgencyOrganizationId
            ),
            eq(governedSitePackages.status, 'active'),
            eq(
              governedSitePackageVersions.id,
              input.packageVersionId
            )
          )
        )
        .limit(1);
      if (!rows[0]) {
        throw new SiteInvariantError(
          'The governed package version was not found',
          'site_governed_package_version_not_found'
        );
      }
      return {
        packageId: rows[0].packageId,
        versionId: rows[0].versionId,
        document: governedSitePackageDocumentSchema.parse(
          rows[0].value
        ),
      };
    }
  );
}

export async function adoptGovernedSitePackageVersion(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    ownerAgencyOrganizationId: string;
    siteId: string;
    packageId: string;
    packageVersionId: string;
    expectedDraftRevision: number;
    requestId: string;
  }
) {
  const source = await loadGovernedVersionForDistributor(database, input);
  const site = await getSite(database, {
    userId: input.userId,
    ownerOrganizationId: input.distributorOrganizationId,
    siteType: 'distributor',
    siteId: input.siteId,
    requestId: input.requestId,
  });
  if (site.draft.revision !== input.expectedDraftRevision) {
    throw new SiteInvariantError(
      'The site draft changed after it was loaded',
      'site_revision_conflict'
    );
  }
  let document: SiteDocument;
  try {
    document = applyGovernedPackageDocument({
      document: site.draft.document,
      packageId: source.packageId,
      packageVersionId: source.versionId,
      packageDocument: source.document,
    });
  } catch {
    throw new SiteInvariantError(
      'The governed package is incompatible with this site',
      'site_governed_package_incompatible'
    );
  }
  return saveSiteDraft(database, {
    userId: input.userId,
    ownerOrganizationId: input.distributorOrganizationId,
    siteType: 'distributor',
    siteId: input.siteId,
    expectedRevision: input.expectedDraftRevision,
    document,
    governanceAdoptionPackageId: input.packageId,
    requestId: input.requestId,
  });
}

export async function overrideGovernedSiteField(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    siteId: string;
    expectedDraftRevision: number;
    target: SiteDocument['fieldOwnership'][number]['target'];
    value: unknown;
    requestId: string;
  }
) {
  const site = await getSite(database, {
    userId: input.userId,
    ownerOrganizationId: input.distributorOrganizationId,
    siteType: 'distributor',
    siteId: input.siteId,
    requestId: input.requestId,
  });
  if (site.draft.revision !== input.expectedDraftRevision) {
    throw new SiteInvariantError(
      'The site draft changed after it was loaded',
      'site_revision_conflict'
    );
  }
  let document: SiteDocument;
  try {
    document = overrideGovernedField(
      site.draft.document,
      input.target,
      input.value
    );
  } catch {
    throw new SiteInvariantError(
      'The governed field cannot be overridden',
      'site_governed_field_change_forbidden'
    );
  }
  return saveSiteDraft(database, {
    userId: input.userId,
    ownerOrganizationId: input.distributorOrganizationId,
    siteType: 'distributor',
    siteId: input.siteId,
    expectedRevision: input.expectedDraftRevision,
    document,
    requestId: input.requestId,
  });
}
