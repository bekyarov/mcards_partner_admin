import { Suspense } from 'react';
import {
  AdminContentLoading,
  PartnerAdminPageFrame,
} from '@/components/admin/admin-page-frame';
import {
  ModerationManager,
  type ModerationRequest,
} from '@/components/admin/moderation-manager';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { loadPartnerOrganizationManagement } from '@/modules/organizations';
import { loadConfigurationWorkspace } from '@/modules/program-config';
import {
  getSiteForOwner,
  getSiteVersion,
  listSiteModerationSubmissions,
  siteDocumentFromBundle,
} from '@/modules/sites';

export default function ModerationPage() {
  return (
    <PartnerAdminPageFrame
      description="Review distributor-submitted content and configuration changes before they go live across the network."
      title="Moderation"
    >
      <Suspense
        fallback={<AdminContentLoading label="Loading moderation queue…" />}
      >
        <ModerationContent />
      </Suspense>
    </PartnerAdminPageFrame>
  );
}

async function ModerationContent() {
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
  const canDecideConfiguration =
    selectedWorkspace.permissionKeys.includes(
      'distributor.moderation.decide'
    );
  const canDecideSites = selectedWorkspace.permissionKeys.includes(
    'partner.sites.review'
  );
  const configurationItems: ModerationRequest[] = workspaces.flatMap(
    ({ distributor, workspace }) =>
      workspace.configurations.flatMap((configuration) =>
        configuration.submissions
          .filter(({ status }) =>
            ['pending', 'approved', 'rejected'].includes(status)
          )
          .map((submission) => ({
            source: 'configuration' as const,
            id: submission.id,
            distributorId: distributor.id,
            distributorName: distributor.name,
            brandColor: distributor.brandColor,
            configurationKind: configuration.kind,
            version: submission.comparison.submitted.version,
            contentHash: submission.comparison.submitted.contentHash,
            submittedAt: submission.submittedAt,
            status:
              submission.status === 'approved'
                ? ('approved' as const)
                : submission.status === 'rejected'
                  ? ('rejected' as const)
                  : ('pending' as const),
            decisionReason: submission.decisionReason,
            priority: submission.comparison.currentPublished
              ? ('standard' as const)
              : ('high' as const),
            canDecide: canDecideConfiguration,
            proposedValue: submission.comparison.submitted.document,
            currentValue:
              submission.comparison.currentPublished?.document ?? null,
          }))
      )
  );
  const siteItems: ModerationRequest[] = (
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
            .filter(({ status }) =>
              ['pending', 'approved', 'changes_requested'].includes(status)
            )
            .map(
              (submission): ModerationRequest => ({
                source: 'site',
                id: submission.id,
                distributorId: distributor.id,
                distributorName: distributor.name,
                brandColor: distributor.brandColor,
                siteId: site.id,
                sourceDraftRevision: submission.sourceDraftRevision,
                contentHash: submission.contentHash,
                submittedAt: submission.submittedAt,
                status:
                  submission.status === 'approved'
                    ? 'approved'
                    : submission.status === 'changes_requested'
                      ? 'rejected'
                      : 'pending',
                decisionReason: submission.decisionReason,
                priority: currentPublishedSnapshot ? 'standard' : 'high',
                canDecide: canDecideSites,
                proposedValue: submission.snapshot,
                currentValue: currentPublishedSnapshot,
              })
            );
        } catch {
          return [];
        }
      })
    )
  ).flat();
  return <ModerationManager items={[...configurationItems, ...siteItems]} />;
}
