import { and, eq } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { supportsCompiledBundle } from '../domain/compiler';
import type { SiteType } from '../domain/site-document';
import { sites, siteVersions } from '../infrastructure/db/schema';
import { enqueueSiteResolutionInvalidation } from './publication';
import {
  SiteInvariantError,
  sitePermissionFor,
} from './sites';

export async function changeSiteAvailability(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    action: 'suspend' | 'restore';
    reason: string;
    requestId: string;
  }
) {
  const reason = input.reason.trim();
  if (!reason || reason.length > 2_000) {
    throw new SiteInvariantError(
      'A bounded reason is required',
      'site_status_reason_invalid'
    );
  }
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'publish'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const rows = await transaction
        .select({
          site: sites,
          bundle: siteVersions.bundle,
        })
        .from(sites)
        .leftJoin(
          siteVersions,
          eq(siteVersions.id, sites.publishedVersionId)
        )
        .where(
          and(
            eq(sites.id, input.siteId),
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, input.siteType)
          )
        )
        .limit(1)
        .for('update');
      const row = rows[0];
      if (!row) {
        throw new SiteInvariantError(
          'The site was not found',
          'site_not_found'
        );
      }
      const expected =
        input.action === 'suspend'
          ? ['active', 'draft']
          : ['suspended'];
      if (!expected.includes(row.site.status)) {
        throw new SiteInvariantError(
          'The site cannot change to that availability state',
          'site_status_transition_invalid'
        );
      }
      if (
        input.action === 'restore' &&
        row.site.publishedVersionId &&
        (!row.bundle || !supportsCompiledBundle(row.bundle))
      ) {
        throw new SiteInvariantError(
          'The last published version is no longer renderable',
          'site_version_unsupported'
        );
      }
      const status =
        input.action === 'suspend'
          ? 'suspended'
          : row.site.publishedVersionId
            ? 'active'
            : 'draft';
      const now = new Date();
      const updated = await transaction
        .update(sites)
        .set({
          status,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(sites.id, row.site.id))
        .returning();
      await enqueueSiteResolutionInvalidation(transaction, {
        siteId: row.site.id,
        ownerOrganizationId: input.ownerOrganizationId,
        reason: 'status',
        changeId: `${row.site.id}:${now.toISOString()}`,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'site',
        targetId: row.site.id,
        action:
          input.action === 'suspend'
            ? 'site.suspended'
            : 'site.restored',
        requestId: input.requestId,
        metadata: { reason },
        beforeMetadata: { status: row.site.status },
        afterMetadata: {
          status,
          publishedVersionId: row.site.publishedVersionId,
        },
      });
      return {
        id: updated[0]!.id,
        status: updated[0]!.status,
        publicationStatus: updated[0]!.publicationStatus,
        publishedVersionId: updated[0]!.publishedVersionId,
        updatedAt: updated[0]!.updatedAt.toISOString(),
      };
    }
  );
}
