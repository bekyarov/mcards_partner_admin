import { AdminFrame } from '@/components/admin/admin-frame';
import {
  ConfigurationModerationConsole,
  type ConfigurationModerationItem,
} from '@/components/admin/configuration-moderation-console';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import {
  SiteModerationConsole,
  type SiteModerationItem,
} from '@/components/sites/site-moderation-console';
import { db } from '@/lib/db';
import { partnerAdminNav } from '@/lib/network-builder/admin-navigation';
import { loadPartnerOrganizationManagement } from '@/modules/organizations';
import { loadConfigurationWorkspace } from '@/modules/program-config';
import {
  getSiteForOwner,
  getSiteVersion,
  listSiteModerationSubmissions,
  siteDocumentFromBundle,
} from '@/modules/sites';

export default async function ModerationPage() {
  const { session, selectedWorkspace } =
    await requirePortalWorkspace('partner');
  if (!selectedWorkspace) return null;
  const portfolio = await loadPartnerOrganizationManagement(db, {
    userId: session.user.id,
    partnerOrganizationId: selectedWorkspace.organizationId,
    requestId: crypto.randomUUID(),
  });
  const workspaces = await Promise.all(
    portfolio.distributors.map(async (distributor) => ({
      distributor,
      workspace: await loadConfigurationWorkspace(db, {
        userId: session.user.id,
        distributorOrganizationId: distributor.id,
        requestId: crypto.randomUUID(),
      }),
    }))
  );
  const items: ConfigurationModerationItem[] = workspaces.flatMap(
    ({ distributor, workspace }) =>
      workspace.configurations.flatMap((configuration) =>
        configuration.submissions
          .filter(({ status }) => status === 'pending')
          .map((submission) => ({
            distributorOrganizationId: distributor.id,
            distributorName: distributor.name,
            kind: configuration.kind,
            submissionId: submission.id,
            versionId: submission.versionId,
            version: submission.comparison.submitted.version,
            contentHash: submission.comparison.submitted.contentHash,
            submittedAt: submission.submittedAt,
            submittedDocument:
              submission.comparison.submitted.document,
            currentPublishedDocument:
              submission.comparison.currentPublished?.document ?? null,
          }))
      )
  );
  const siteItems = (
    await Promise.all(
      portfolio.distributors.map(async (distributor) => {
        try {
          const site = await getSiteForOwner(db, {
            userId: session.user.id,
            ownerOrganizationId: distributor.id,
            siteType: 'distributor',
            requestId: crypto.randomUUID(),
          });
          const submissions = await listSiteModerationSubmissions(db, {
            userId: session.user.id,
            ownerOrganizationId: distributor.id,
            siteId: site.id,
            audience: 'agency',
            requestId: crypto.randomUUID(),
          });
          const publishedVersion = site.publishedVersionId
            ? await getSiteVersion(db, {
                userId: session.user.id,
                ownerOrganizationId: distributor.id,
                siteType: 'distributor',
                siteId: site.id,
                versionId: site.publishedVersionId,
                requestId: crypto.randomUUID(),
              })
            : null;
          const currentPublishedSnapshot = publishedVersion
            ? siteDocumentFromBundle(publishedVersion.bundle)
            : null;
          return submissions
            .filter(({ status }) => status === 'pending')
            .map(
              (submission): SiteModerationItem => ({
                distributorOrganizationId: distributor.id,
                distributorName: distributor.name,
                siteId: site.id,
                submissionId: submission.id,
                sourceDraftRevision: submission.sourceDraftRevision,
                contentHash: submission.contentHash,
                submittedAt: submission.submittedAt,
                snapshot: submission.snapshot,
                currentPublishedSnapshot,
              })
            );
        } catch {
          return [];
        }
      })
    )
  ).flat();
  return (
    <AdminFrame
      description="Compare immutable Distributor revisions and record durable, audited moderation decisions."
      navItems={partnerAdminNav()}
      role="partner_admin"
      scope={selectedWorkspace.name}
      title="Moderation"
    >
      {items.length > 0 ? (
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">
              Distributor configuration reviews
            </h2>
            <p className="text-sm text-zinc-500">
              Pending configuration revisions requiring an Agency decision.
            </p>
          </div>
          <ConfigurationModerationConsole
            canDecide={selectedWorkspace.permissionKeys.includes(
              'distributor.moderation.decide'
            )}
            items={items}
          />
        </section>
      ) : null}
      <SiteModerationConsole
        canDecide={selectedWorkspace.permissionKeys.includes(
          'partner.sites.review'
        )}
        items={siteItems}
      />
    </AdminFrame>
  );
}
