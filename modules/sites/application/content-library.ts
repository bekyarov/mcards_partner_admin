import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { canonicalSha256 } from '@/platform/idempotency';
import {
  requireValidSiteContentValue,
  type SiteContentEntryType,
} from '../domain/content-library';
import type { SiteType } from '../domain/site-document';
import {
  siteContentEntries,
  siteContentEntryVersions,
  siteReferenceUsages,
  sites,
} from '../infrastructure/db/schema';
import {
  SiteInvariantError,
  sitePermissionFor,
} from './sites';

function serializeVersion(
  version: typeof siteContentEntryVersions.$inferSelect
) {
  return {
    id: version.id,
    entryId: version.entryId,
    versionNumber: version.versionNumber,
    schemaVersion: version.schemaVersion,
    contentHash: version.contentHash,
    value: version.value,
    createdAt: version.createdAt.toISOString(),
    createdByUserId: version.createdByUserId,
  };
}

async function assertSite(
  transaction: Parameters<Parameters<Database['transaction']>[0]>[0],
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
  return rows[0];
}

export async function listSiteContentEntries(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    includeArchived?: boolean;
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
      await assertSite(transaction, input);
      const rows = await transaction
        .select({
          entry: siteContentEntries,
          currentVersion: siteContentEntryVersions,
        })
        .from(siteContentEntries)
        .leftJoin(
          siteContentEntryVersions,
          eq(
            siteContentEntryVersions.id,
            siteContentEntries.currentVersionId
          )
        )
        .where(eq(siteContentEntries.siteId, input.siteId))
        .orderBy(asc(siteContentEntries.entryType), asc(siteContentEntries.name));
      return rows
        .filter(
          ({ entry }) => input.includeArchived || entry.archivedAt === null
        )
        .map(({ entry, currentVersion }) => ({
          id: entry.id,
          siteId: entry.siteId,
          entryType: entry.entryType,
          name: entry.name,
          archivedAt: entry.archivedAt?.toISOString() ?? null,
          currentVersion: currentVersion
            ? serializeVersion(currentVersion)
            : null,
        }));
    }
  );
}

export async function getSiteContentEntry(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    entryId: string;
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
      await assertSite(transaction, input);
      const entryRows = await transaction
        .select()
        .from(siteContentEntries)
        .where(
          and(
            eq(siteContentEntries.id, input.entryId),
            eq(siteContentEntries.siteId, input.siteId)
          )
        )
        .limit(1);
      const entry = entryRows[0];
      if (!entry) {
        throw new SiteInvariantError(
          'The content entry was not found',
          'site_content_entry_not_found'
        );
      }
      const versions = await transaction
        .select()
        .from(siteContentEntryVersions)
        .where(eq(siteContentEntryVersions.entryId, entry.id))
        .orderBy(desc(siteContentEntryVersions.versionNumber));
      const versionIds = versions.map(({ id }) => id);
      const usages =
        versionIds.length === 0
          ? []
          : await transaction
              .select({
                contentEntryVersionId:
                  siteReferenceUsages.contentEntryVersionId,
                draftId: siteReferenceUsages.draftId,
                versionId: siteReferenceUsages.versionId,
                pageId: siteReferenceUsages.pageId,
                sectionId: siteReferenceUsages.sectionId,
                fieldPath: siteReferenceUsages.fieldPath,
              })
              .from(siteReferenceUsages)
              .where(
                inArray(
                  siteReferenceUsages.contentEntryVersionId,
                  versionIds
                )
              );
      return {
        id: entry.id,
        siteId: entry.siteId,
        entryType: entry.entryType,
        name: entry.name,
        currentVersionId: entry.currentVersionId,
        archivedAt: entry.archivedAt?.toISOString() ?? null,
        versions: versions.map((version) => ({
          ...serializeVersion(version),
          usages: usages.filter(
            ({ contentEntryVersionId }) =>
              contentEntryVersionId === version.id
          ),
        })),
      };
    }
  );
}

export async function createSiteContentEntry(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    entryType: SiteContentEntryType;
    name: string;
    value: unknown;
    requestId: string;
  }
) {
  const name = input.name.trim();
  if (!name || name.length > 160) {
    throw new SiteInvariantError(
      'Content entry names must be between 1 and 160 characters',
      'site_content_name_invalid'
    );
  }
  const value = requireValidSiteContentValue(input.entryType, input.value);
  const contentHash = await canonicalSha256(value);
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'write'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const site = await assertSite(transaction, input);
      if (site.status === 'archived') {
        throw new SiteInvariantError(
          'Archived site content cannot be changed',
          'site_archived'
        );
      }
      const now = new Date();
      const entries = await transaction
        .insert(siteContentEntries)
        .values({
          siteId: input.siteId,
          entryType: input.entryType,
          name,
          createdAt: now,
          createdByUserId: input.userId,
        })
        .returning();
      const entry = entries[0]!;
      const versions = await transaction
        .insert(siteContentEntryVersions)
        .values({
          entryId: entry.id,
          versionNumber: 1,
          schemaVersion: 1,
          contentHash,
          value,
          createdAt: now,
          createdByUserId: input.userId,
        })
        .returning();
      const version = versions[0]!;
      await transaction
        .update(siteContentEntries)
        .set({ currentVersionId: version.id })
        .where(eq(siteContentEntries.id, entry.id));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'site_content_entry',
        targetId: entry.id,
        action: 'site.content_entry_created',
        requestId: input.requestId,
        afterMetadata: {
          entryType: input.entryType,
          versionId: version.id,
          versionNumber: 1,
          contentHash,
        },
      });
      return {
        id: entry.id,
        siteId: entry.siteId,
        entryType: entry.entryType,
        name: entry.name,
        currentVersion: serializeVersion(version),
      };
    }
  );
}

export async function createSiteContentEntryVersion(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    entryId: string;
    expectedCurrentVersionId: string;
    value: unknown;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'write'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await assertSite(transaction, input);
      const entryRows = await transaction
        .select()
        .from(siteContentEntries)
        .where(
          and(
            eq(siteContentEntries.id, input.entryId),
            eq(siteContentEntries.siteId, input.siteId)
          )
        )
        .limit(1)
        .for('update');
      const entry = entryRows[0];
      if (!entry || entry.archivedAt) {
        throw new SiteInvariantError(
          'The content entry was not found',
          'site_content_entry_not_found'
        );
      }
      if (entry.currentVersionId !== input.expectedCurrentVersionId) {
        throw new SiteInvariantError(
          'The content entry changed after it was loaded',
          'site_content_revision_conflict'
        );
      }
      const value = requireValidSiteContentValue(
        entry.entryType as SiteContentEntryType,
        input.value
      );
      const contentHash = await canonicalSha256(value);
      const currentRows = await transaction
        .select()
        .from(siteContentEntryVersions)
        .where(eq(siteContentEntryVersions.id, entry.currentVersionId))
        .limit(1);
      const current = currentRows[0];
      if (!current) {
        throw new SiteInvariantError(
          'The current content version was not found',
          'site_content_version_not_found'
        );
      }
      if (current.contentHash === contentHash) {
        return serializeVersion(current);
      }
      const now = new Date();
      const versionRows = await transaction
        .insert(siteContentEntryVersions)
        .values({
          entryId: entry.id,
          versionNumber: current.versionNumber + 1,
          schemaVersion: 1,
          contentHash,
          value,
          createdAt: now,
          createdByUserId: input.userId,
        })
        .returning();
      const version = versionRows[0]!;
      const updated = await transaction
        .update(siteContentEntries)
        .set({ currentVersionId: version.id })
        .where(
          and(
            eq(siteContentEntries.id, entry.id),
            eq(
              siteContentEntries.currentVersionId,
              input.expectedCurrentVersionId
            )
          )
        )
        .returning({ id: siteContentEntries.id });
      if (!updated[0]) {
        throw new SiteInvariantError(
          'The content entry changed after it was loaded',
          'site_content_revision_conflict'
        );
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'site_content_entry',
        targetId: entry.id,
        action: 'site.content_entry_version_created',
        requestId: input.requestId,
        beforeMetadata: {
          versionId: current.id,
          versionNumber: current.versionNumber,
          contentHash: current.contentHash,
        },
        afterMetadata: {
          versionId: version.id,
          versionNumber: version.versionNumber,
          contentHash,
        },
      });
      return serializeVersion(version);
    }
  );
}
