import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import {
  AdminContentLoading,
  DistributorAdminPageFrame,
} from '@/components/admin/admin-page-frame';
import { AppMarketplaceEditor } from '@/components/distributor/app-marketplace-editor';
import { MensaProviderControls } from '@/components/distributor/mensa-provider-controls';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { loadDistributorFeatureBundle } from '@/modules/integrations-mcards';
import { loadDistributorAppMarketplace } from '@/modules/program-config';

export default function DistributorFeaturesPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  return (
    <DistributorAdminPageFrame
      description="Publish approved app composition, then reconcile entitled features to the mapped mCards bundle."
      title="App marketplace"
    >
      <Suspense
        fallback={<AdminContentLoading label="Loading app marketplace…" variant="form" />}
      >
        <DistributorFeaturesContent params={params} />
      </Suspense>
    </DistributorAdminPageFrame>
  );
}

async function DistributorFeaturesContent({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  const { distributor: organizationId } = await params;
  const { session, selectedWorkspace } = await requirePortalWorkspace(
    'distributor',
    organizationId
  );
  if (
    !selectedWorkspace
    || selectedWorkspace.organizationId !== organizationId
  ) {
    notFound();
  }
  const marketplace = await loadDistributorAppMarketplace(db, {
      userId: session.user.id,
      distributorOrganizationId: organizationId,
      requestId: crypto.randomUUID(),
    });
  const permissions = new Set(selectedWorkspace.permissionKeys);
  let features: Awaited<ReturnType<typeof loadDistributorFeatureBundle>> | null =
    null;
  let featureError: string | null = null;
  if (permissions.has('distributor.configuration.read')) {
    try {
      features = await loadDistributorFeatureBundle(db, {
        userId: session.user.id,
        distributorOrganizationId: organizationId,
        requestId: crypto.randomUUID(),
      });
    } catch (error) {
      featureError =
        error instanceof Error && error.name === 'MCardsProviderError'
          ? 'Provider feature availability is temporarily unavailable. No local fallback is shown.'
          : 'Feature controls are unavailable until app composition, entitlement, provider links, and mapping are ready.';
    }
  }
  return (
    <>
      <AppMarketplaceEditor
        initialModel={marketplace}
        provider={{
          mappedCardCount: features?.cardIds.length ?? 0,
          error: featureError,
        }}
      />
      <details className="rounded-lg border bg-white p-5">
        <summary className="cursor-pointer font-medium">
          Provider diagnostics and individual recovery
        </summary>
        <div className="mt-5">
          <MensaProviderControls
            canPublish={permissions.has('distributor.configuration.publish')}
            canWrite={permissions.has('distributor.configuration.write')}
            featureError={featureError}
            features={features}
            mode="features"
            organizationId={organizationId}
          />
        </div>
      </details>
    </>
  );
}
